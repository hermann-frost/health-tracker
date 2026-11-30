import { expect, openTab, test } from './fixtures';

test.describe('Offline', () => {
  test('works without network after the first visit', async ({ app, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright can only control service workers reliably in Chromium');
    await app.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once so the page is controlled by the service worker.
    await app.reload();
    await expect.poll(() => app.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    await context.setOffline(true);
    await app.reload();
    await expect(app.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
    await openTab(app, 'Sport');
    await expect(app.getByRole('heading', { name: 'Sport' })).toBeVisible();
    await expect(app.locator('img.logo')).toHaveCount(0); // not on this screen
    await openTab(app, 'Übersicht');
    await expect(app.locator('img.logo')).toHaveJSProperty('complete', true);
    await context.setOffline(false);
  });
});
