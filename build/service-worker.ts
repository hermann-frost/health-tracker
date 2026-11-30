import { createHash } from 'node:crypto';

export interface BuiltFile {
  /** Path relative to the output directory, with forward slashes. */
  path: string;
  content: Uint8Array | string;
}

/** Placeholders in src/service-worker/sw.template.js. */
export const PLACEHOLDERS = { cacheName: '__CACHE_NAME__', precacheFiles: '__PRECACHE_FILES__' } as const;

/** Files that are not precached: the service worker itself and source maps. */
export function isPrecached(path: string): boolean {
  return path !== 'sw.js' && !path.endsWith('.map');
}

/**
 * Cache name derived from the content of all files, so every deployment that changes
 * anything gets a fresh cache, and identical builds keep the same one.
 */
export function cacheNameFor(files: readonly BuiltFile[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path)))
    hash.update(file.path).update('\0').update(file.content);
  return `health-tracker-${hash.digest('hex').slice(0, 12)}`;
}

/** Fills the template with the cache name and the list of files to precache. */
export function renderServiceWorker(template: string, files: readonly BuiltFile[]): string {
  const precached = files.filter((file) => isPrecached(file.path));
  const urls = ['./', ...precached.map((file) => `./${file.path}`).sort()];
  for (const placeholder of Object.values(PLACEHOLDERS)) {
    if (!template.includes(placeholder)) throw new Error(`Service worker template is missing ${placeholder}`);
  }
  return template
    .replaceAll(PLACEHOLDERS.cacheName, cacheNameFor(precached))
    .replaceAll(PLACEHOLDERS.precacheFiles, JSON.stringify(urls));
}
