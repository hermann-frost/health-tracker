import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { contentSecurityPolicy } from './build/csp-plugin.ts';
import { serviceWorker } from './build/service-worker-plugin.ts';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Relative base so the app works under any GitHub Pages sub-path (e.g. /health-tracker/).
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    emptyOutDir: true,
    // Never inline assets as data: URIs; keeps the Content-Security-Policy strict.
    assetsInlineLimit: 0,
  },
  plugins: [contentSecurityPolicy(), serviceWorker()],
  server: { port: 5173 },
  preview: { port: 4173 },
});
