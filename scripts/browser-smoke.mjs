import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium, expect } from '@playwright/test';

const [origin, mode] = process.argv.slice(2);
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(['dev', 'preview'].includes(mode));
const fixture = { name: 'Fixture User', email: 'fixture@example.invalid', token: 'local-fixture-token' };
const requests = [];
const api = createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  requests.push({ path: req.url, method: req.method, body: raw && JSON.parse(raw), auth: req.headers.authorization });
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/login') res.end(JSON.stringify(fixture));
  else if (req.url === '/api/register') res.end(JSON.stringify({ ok: true }));
  else if (req.url === '/api/users') res.end(JSON.stringify({ users: [fixture] }));
  else if (req.url === '/api/logout') res.end(JSON.stringify({ ok: true }));
  else { res.statusCode = 404; res.end('{}'); }
});
if (mode === 'dev') await new Promise((resolve, reject) => api.listen(8000, '127.0.0.1', resolve).once('error', reject));

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  // No live CDN request: serve the installed 5.1.3 bytes that match the
  // application's existing subresource integrity, including Bootstrap's dropdown.
  const require = createRequire(import.meta.url);
  const bundle = await readFile(require.resolve('bootstrap/dist/js/bootstrap.bundle.min.js'));
  assert.equal(createHash('sha384').update(bundle).digest('base64'),
    'ka7Sk0Gln4gmtz2MlQnikT1wXgYsOg+OMhuP+IlRH9sENBO0LRn5q+8nbTov4+1p');
  await page.route('https://cdn.jsdelivr.net/**', (route) => {
    if (route.request().url() === 'https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/js/bootstrap.bundle.min.js') {
      return route.fulfill({ body: bundle, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    }
    return route.abort();
  });
  await page.goto(origin);
  const landing = page.getByRole('heading', { name: 'Welcome to the app' });
  await expect(landing).toBeVisible();
  await expect(page.locator('nav.navbar')).toHaveCSS('display', 'flex');
  await expect(page.getByRole('img', { name: 'logo' })).toHaveJSProperty('complete', true);
  assert.ok(await page.getByRole('img', { name: 'logo' }).evaluate(img => img.naturalWidth > 0));
  for (const asset of ['/manifest.json', '/favicon.ico', '/logo192.png', '/logo512.png', '/robots.txt']) {
    const response = await page.request.get(origin + asset);
    assert.equal(response.status(), 200, asset);
    assert.ok(!(await response.body()).subarray(0, 15).toString().toLowerCase().startsWith('<!doctype html'), asset);
  }
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  assert.equal(await page.locator('link[href*="bootstrap@5.1.3"]').count(), 1);
  assert.equal(await page.locator('script[src*="bootstrap@5.1.3"]').count(), 1);
  await page.getByRole('link', { name: 'Get Started' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Register' })).toBeVisible();
  if (mode === 'dev') {
    await page.getByPlaceholder('Name', { exact: true }).fill(fixture.name);
    await page.getByPlaceholder('Email', { exact: true }).fill(fixture.email);
    await page.getByPlaceholder('Password', { exact: true }).fill('fixture-only-password');
    await page.locator('form.signin-form button[type=submit]').click();
    const registerNotice = page.getByRole('dialog', { name: 'Success' });
    await expect(registerNotice).toContainText('User registered successfully');
    await registerNotice.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to Login' })).toBeVisible();
    await page.getByPlaceholder('Email', { exact: true }).fill(fixture.email);
    await page.getByPlaceholder('Password', { exact: true }).fill('fixture-only-password');
    await page.locator('form.signin-form button[type=submit]').click();
    const loginNotice = page.getByRole('dialog', { name: 'Success' });
    await expect(loginNotice).toContainText('User logged in successfully');
    await loginNotice.getByRole('button', { name: 'OK' }).click();
    await expect(landing).toBeVisible();
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('userInfo'))), fixture);
    await page.goto(origin + '/users');
    await expect(page.getByRole('heading', { name: 'List of Users' })).toBeVisible();
    await expect(page.getByText(fixture.name, { exact: true }).first()).toBeVisible();
    assert.ok(requests.some(r => r.path === '/api/register' && r.method === 'POST' && r.body.name === fixture.name));
    assert.ok(requests.some(r => r.path === '/api/login' && r.method === 'POST' && r.body.email === fixture.email));
    assert.ok(requests.some(r => r.path === '/api/users' && r.method === 'GET' && r.auth === 'Bearer ' + fixture.token));

    await page.locator('#dropdown09').click();
    await page.getByRole('link', { name: 'Logout', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    const logoutNotice = page.getByRole('dialog', { name: /logged out!/i });
    await expect(logoutNotice).toBeVisible();
    await logoutNotice.getByRole('button', { name: 'OK' }).click();
    await expect(landing).toBeVisible();
    assert.equal(await page.evaluate(() => localStorage.getItem('userInfo')), null);
    assert.ok(requests.some(r => r.path === '/api/logout' && r.method === 'POST' && r.auth === 'Bearer ' + fixture.token));
    const usersBefore = requests.filter(r => r.path === '/api/users').length;
    await page.goto(origin + '/users');
    await expect(landing).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    assert.equal(requests.filter(r => r.path === '/api/users').length, usersBefore);
  } else {
    await page.goto(origin + '/login');
    await expect(page.getByRole('heading', { name: 'Welcome to Login' })).toBeVisible();
    await page.goto(origin + '/users');
    await expect(landing).toBeVisible();
  }
  assert.deepEqual(pageErrors, []);
  console.log('Browser smoke passed:', mode, origin);
} finally {
  await browser.close();
  if (mode === 'dev') api.close();
}
