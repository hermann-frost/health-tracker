import { test as base, expect, type Page } from '@playwright/test';

/** Fixed "now" for all tests: Monday, 30 Nov 2026, 10:00 in Berlin. */
export const NOW = new Date('2026-11-30T10:00:00+01:00');
export const TODAY = '2026-11-30';

interface Fixtures {
  /** The app, freshly opened with empty storage. Fails the test on any page error. */
  app: Page;
  /** Every URL the page requested during the test. */
  requests: string[];
}

export const test = base.extend<Fixtures>({
  requests: async ({ page }, use) => {
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    await use(urls);
  },
  app: async ({ page, requests }, use) => {
    void requests;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(NOW);
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
    await use(page);
    expect(errors, 'uncaught errors in the page').toEqual([]);
  },
});

export { expect };

/** Opens an area through the tab bar. */
export async function openTab(
  page: Page,
  name: 'Übersicht' | 'Ernährung' | 'Schritte' | 'Sport' | 'Körper',
): Promise<void> {
  await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name }).click();
}

/** The open bottom sheet. */
export const sheet = (page: Page) => page.getByRole('dialog');

/** Stored app data (as the app writes it to localStorage). */
export async function storedData(page: Page): Promise<Record<string, Record<string, unknown>>> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('health-tracker-v1') ?? '{}'));
}
