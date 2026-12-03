import { describe, expect, it } from 'vitest';
import { homeScreenAppUrl, shortcutRunUrl } from '../../../src/platform/shortcuts';

describe('Shortcut round trip', () => {
  it('opens the installed web app at its own address', () => {
    expect(homeScreenAppUrl({ host: 'hermann-frost.github.io', pathname: '/health-tracker/' })).toBe(
      'webapp://hermann-frost.github.io/health-tracker/',
    );
  });

  it('runs the shortcut by name and returns after success, cancel and error', () => {
    const url = new URL(shortcutRunUrl('Schritte holen', 'webapp://hermann-frost.github.io/health-tracker/'));
    expect(url.protocol).toBe('shortcuts:');
    expect(url.href.startsWith('shortcuts://x-callback-url/run-shortcut?')).toBe(true);
    expect(url.searchParams.get('name')).toBe('Schritte holen');
    for (const key of ['x-success', 'x-cancel', 'x-error']) {
      expect(url.searchParams.get(key)).toBe('webapp://hermann-frost.github.io/health-tracker/');
    }
  });

  it('encodes spaces as %20, as Shortcuts expects', () => {
    expect(shortcutRunUrl('Schritte holen', 'x')).toContain('name=Schritte%20holen&');
  });
});
