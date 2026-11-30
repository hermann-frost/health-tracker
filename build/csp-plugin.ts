import type { Plugin } from 'vite';
import { buildCspPolicy } from './csp.ts';

/**
 * Injects the Content-Security-Policy meta tag into index.html for production builds.
 * (Not used in dev mode, where Vite needs a WebSocket for hot reload.)
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'health-tracker:csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tag = `<meta http-equiv="Content-Security-Policy" content="${buildCspPolicy()}">`;
        return html.replace('<head>', `<head>\n    ${tag}`);
      },
    },
  };
}
