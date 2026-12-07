# React Boilerplate

Use Node 22.22.2 or newer on the Node 22 line (see package.json). Run `npm ci` to install.

- `npm start` starts development on localhost:3000, with hot reload. `HOST`,
  `PORT`, and `BROWSER=none` can configure the local server.
- `npm test` watches the existing app smoke test; use `npm test -- --run` for CI.
- `npm run lint` runs the original React app lint rules. They also run during build.
- `npm run build` creates the production bundle in `build/`. Vite configuration
  is editable in this repo; no eject step is needed.
- `npm run preview` serves the built output locally for inspection.
- `npm run test:browser -- http://127.0.0.1:3000 dev` checks routing, assets,
  and the local API path. The test starts a fake API on localhost:8000 and
  must not run alongside a real API on that port. Use `preview` in place of
  `dev` for a static-only check and supply the preview URL.

The development server forwards `/api` to `http://127.0.0.1:8000`. The
production bundle has no embedded proxy, so a hosting server still needs to
serve the API on the same origin and fall back to `index.html` for client routes.

If you add a browser setting, expose only nonsecret `REACT_APP_*` values via
`import.meta.env`. None are currently used by the app. `PUBLIC_URL` optionally
sets the asset base. The existing web app manifest and icons are still copied;
there was no service worker and this change does not add one.
