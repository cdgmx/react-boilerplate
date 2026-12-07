import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { browserslist } = require('./package.json');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['HOST', 'PORT', 'PUBLIC_URL', 'BROWSER', 'GENERATE_SOURCEMAP']);
  return {
    base: env.PUBLIC_URL || '/',
    envPrefix: 'REACT_APP_',
    plugins: [react(), legacy({ targets: browserslist.production })],
    server: {
      host: env.HOST || '127.0.0.1',
      port: Number(env.PORT || 3000),
      strictPort: true,
      open: env.BROWSER !== 'none' && !process.env.CI,
      proxy: { '^/api(?:/|$)': 'http://127.0.0.1:8000' },
    },
    preview: { proxy: {} },
    build: { outDir: 'build', sourcemap: env.GENERATE_SOURCEMAP !== 'false' },
    test: { globals: true, environment: 'jsdom', setupFiles: './src/setupTests.js' },
  };
});
