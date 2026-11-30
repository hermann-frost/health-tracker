import { expect, openTab, sheet, test } from './fixtures';

/**
 * Privacy guarantee: the app never talks to anything but its own origin, and the
 * browser blocks any attempt to do so (Content Security Policy).
 */
test.describe('Privacy', () => {
  test('only loads files from its own origin while being used', async ({ app, requests, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Beispiele laden' }).first().click();
    await app.getByRole('textbox', { name: /Wasser/ }).fill('250');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Wiegen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Gewicht' }).fill('80');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await openTab(app, 'Übersicht');

    const foreign = requests.filter(
      (url) => !url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:'),
    );
    expect(foreign).toEqual([]);
    // Only GET requests for app files: nothing is ever uploaded.
    expect(requests.every((url) => !url.includes('?'))).toBe(true);
  });

  test('ships a Content Security Policy that blocks other servers', async ({ app }) => {
    const policy = await app.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(policy).toContain("connect-src 'self'");
    expect(policy).toContain("form-action 'none'");

    const result = await app.evaluate(async () => {
      const violations: string[] = [];
      document.addEventListener('securitypolicyviolation', (event) =>
        violations.push(event.violatedDirective),
      );
      let fetched = true;
      try {
        await fetch('https://example.com/collect', { method: 'POST', body: 'data', mode: 'no-cors' });
      } catch {
        fetched = false;
      }
      const beacon = navigator.sendBeacon?.('https://example.com/beacon', 'data') ?? false;
      await new Promise((resolve) => setTimeout(resolve, 100));
      return { fetched, beacon, violations };
    });
    expect(result.fetched).toBe(false);
    expect(result.violations.some((d) => d.startsWith('connect-src'))).toBe(true);
  });

  test('stores data only in the browser storage of the device', async ({ app }) => {
    await openTab(app, 'Schritte');
    await app.getByRole('button', { name: 'Eintragen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Schritte' }).fill('5000');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    const cookies = await app.context().cookies();
    expect(cookies).toEqual([]);
    const keys = await app.evaluate(() => Object.keys(localStorage));
    expect(keys).toEqual(['health-tracker-v1']);
  });
});
