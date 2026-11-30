/**
 * Content-Security-Policy for the production build.
 *
 * The policy is the technical guarantee behind "data never leaves the device":
 * the browser refuses every connection to another host, every form submission
 * and every script that is not part of the app itself.
 */
export const CSP_DIRECTIVES: Readonly<Record<string, string>> = {
  'default-src': "'self'",
  'script-src': "'self'",
  // Inline style attributes are used for chart bar widths and colours.
  'style-src': "'self' 'unsafe-inline'",
  'img-src': "'self' data: blob:",
  'font-src': "'self'",
  // Only the app's own origin (service worker / module preloads). No third-party hosts.
  'connect-src': "'self'",
  'worker-src': "'self'",
  'manifest-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': "'none'",
};

export function buildCspPolicy(directives: Readonly<Record<string, string>> = CSP_DIRECTIVES): string {
  return Object.entries(directives)
    .map(([name, value]) => `${name} ${value}`)
    .join('; ');
}
