import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cacheNameFor, isPrecached, PLACEHOLDERS, renderServiceWorker } from '../../../build/service-worker';

const template = readFileSync(new URL('../../../src/service-worker/sw.template.js', import.meta.url), 'utf8');
const files = [
  { path: 'index.html', content: '<html>' },
  { path: 'assets/index-abc.js', content: 'js' },
  { path: 'assets/index-abc.js.map', content: '{}' },
  { path: 'sw.js', content: 'old' },
];

describe('service worker generation', () => {
  it('fills every placeholder', () => {
    const sw = renderServiceWorker(template, files);
    for (const placeholder of Object.values(PLACEHOLDERS)) expect(sw).not.toContain(placeholder);
    expect(sw).toContain('const PRECACHE_FILES = ["./","./assets/index-abc.js","./index.html"];');
  });

  it('does not precache itself or source maps', () => {
    expect(isPrecached('sw.js')).toBe(false);
    expect(isPrecached('a.js.map')).toBe(false);
    expect(isPrecached('icon-512.png')).toBe(true);
  });

  it('changes the cache name only when content changes', () => {
    const a = cacheNameFor(files);
    expect(cacheNameFor([...files].reverse())).toBe(a);
    expect(cacheNameFor([{ path: 'index.html', content: '<html>!' }, ...files.slice(1)])).not.toBe(a);
    expect(a).toMatch(/^health-tracker-[0-9a-f]{12}$/);
  });

  it('fails loudly if the template is broken', () => {
    expect(() => renderServiceWorker('const x = 1;', files)).toThrow(/missing/);
  });
});
