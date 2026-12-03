import { expect, openTab, test } from './fixtures';

test.describe('Übersicht', () => {
  test('shows the five areas as tiles and no progress rings', async ({ app }) => {
    const tiles = app.locator('.tiles .tile');
    await expect(tiles).toHaveCount(5);
    for (const name of ['Ernährung', 'Schritte', 'Sport', 'Gewicht', 'Blutdruck']) {
      await expect(tiles.filter({ hasText: name })).toHaveCount(1);
    }
    await expect(app.locator('main .ring')).toHaveCount(0);
  });

  test('a tile opens its area', async ({ app }) => {
    await app.locator('.tile', { hasText: 'Blutdruck' }).click();
    await expect(app.getByRole('heading', { name: 'Körper' })).toBeVisible();
    await expect(app.getByRole('button', { name: 'Messen' })).toBeVisible();
  });

  test('hidden areas disappear from the overview and the tab bar, data is kept', async ({ app }) => {
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    await app.getByRole('button', { name: /^Sport Laufen/ }).click();
    await openTab(app, 'Übersicht');
    await expect(app.locator('.tiles .tile')).toHaveCount(4);
    await expect(
      app.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Sport' }),
    ).toHaveCount(0);

    await app.reload();
    await expect(app.locator('.tiles .tile')).toHaveCount(4);
  });

  test('works without a horizontal scrollbar on a phone screen', async ({ app }) => {
    for (const tab of ['Übersicht', 'Ernährung', 'Schritte', 'Sport', 'Körper'] as const) {
      await openTab(app, tab);
      const overflow = await app.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, tab).toBeLessThanOrEqual(0);
    }
  });

  test('cannot be zoomed by double tap or pinch, but still scrolls', async ({ app }) => {
    const viewport = await app.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewport).toContain('maximum-scale=1');
    expect(viewport).toContain('user-scalable=no');
    expect(await app.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe(
      'manipulation',
    );
    const pinchBlocked = await app.evaluate(() => {
      const event = new Event('gesturestart', { cancelable: true });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(pinchBlocked).toBe(true);

    const main = app.locator('main');
    await main.evaluate((element) => element.scrollTo(0, 200));
    expect(await main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  });
});
