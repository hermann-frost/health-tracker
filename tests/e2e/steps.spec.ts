import type { Page } from '@playwright/test';
import { expect, openTab, sheet, storedData, test } from './fixtures';

declare global {
  interface Window {
    openedAppUrls?: string[];
  }
}

/**
 * Simulates iOS around the Shortcut: records addresses of other apps the page opens (instead of
 * leaving the page) and puts `clipboard` into the clipboard the app reads.
 */
async function simulateShortcut(app: Page, clipboard: string): Promise<void> {
  await app.evaluate((text) => {
    window.openedAppUrls = [];
    document.addEventListener(
      'click',
      (event) => {
        const link = (event.target as Element).closest?.('a[href^="shortcuts:"]') as HTMLAnchorElement | null;
        if (!link) return;
        event.preventDefault();
        window.openedAppUrls!.push(link.href);
      },
      true,
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => text },
    });
  }, clipboard);
}

/** The app comes back to the foreground (as after the Shortcut). */
const comeBack = (app: Page) => app.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test.describe('Schritte holen', () => {
  test('runs the Shortcut, and after coming back one tap pastes the steps', async ({ app, baseURL }) => {
    await simulateShortcut(app, '2026-11-30_8421\n2026-11-29_10203\n2026-11-28_6400');
    await app.getByRole('button', { name: 'Schritte holen' }).click();

    const [opened] = await app.evaluate(() => window.openedAppUrls!);
    const url = new URL(opened!);
    expect(url.protocol).toBe('shortcuts:');
    expect(url.searchParams.get('name')).toBe('Schritte holen');
    expect(url.searchParams.get('x-success')).toBe(`webapp://${new URL(baseURL!).host}/`);

    // The sheet is ready right away, so nothing depends on how iOS returns to the app.
    await expect(sheet(app).getByRole('heading', { name: 'Schritte einsetzen' })).toBeVisible();
    await comeBack(app);
    await expect(sheet(app).getByRole('heading', { name: 'Schritte einsetzen' })).toHaveCount(1);
    await sheet(app).getByRole('button', { name: 'Einsetzen' }).click();

    await expect(app.getByText('3 Tage übernommen · heute 8.421')).toBeVisible();
    await expect(sheet(app)).toBeHidden();
    expect((await storedData(app)).steps).toEqual({
      '2026-11-30': 8421,
      '2026-11-29': 10203,
      '2026-11-28': 6400,
    });
    await openTab(app, 'Schritte');
    await expect(app.locator('.stats')).toContainText('25.024'); // total
  });

  test('is also on the steps page', async ({ app }) => {
    await simulateShortcut(app, '2026-11-30_100');
    await openTab(app, 'Schritte');
    await app.getByRole('button', { name: 'Schritte holen' }).click();
    expect(await app.evaluate(() => window.openedAppUrls!.length)).toBe(1);
  });

  test('the sheet is offered again if iOS reloads the app on return', async ({ app }) => {
    await simulateShortcut(app, '2026-11-30_8421');
    await app.getByRole('button', { name: 'Schritte holen' }).click();
    await app.reload();
    await expect(sheet(app).getByRole('heading', { name: 'Schritte einsetzen' })).toBeVisible();

    // Only once: switching apps later does not bring it back.
    await sheet(app).getByRole('button', { name: 'Schließen' }).click();
    await comeBack(app);
    await expect(sheet(app)).toBeHidden();
  });

  test('coming back without having asked for steps shows nothing', async ({ app }) => {
    await comeBack(app);
    await expect(sheet(app)).toBeHidden();
  });

  test('says so if the clipboard holds no steps, and allows pasting by hand', async ({ app }) => {
    await simulateShortcut(app, 'Einkaufsliste: Milch');
    await app.getByRole('button', { name: 'Schritte holen' }).click();
    await comeBack(app);
    await sheet(app).getByRole('button', { name: 'Einsetzen' }).click();
    await expect(sheet(app)).toContainText('In der Zwischenablage waren keine Schritte');

    await sheet(app).getByRole('button', { name: 'Text selbst einfügen' }).click();
    await sheet(app)
      .getByRole('textbox', { name: 'Text einfügen' })
      .fill('28.11.2026, 00:00 8.432\n29.11.2026 9001');
    await sheet(app).getByRole('button', { name: '2 Tage übernehmen' }).click();
    await expect(app.getByText('2 Tage übernommen · 29.11. 9.001')).toBeVisible();
    expect((await storedData(app)).steps).toEqual({ '2026-11-28': 8432, '2026-11-29': 9001 });
  });
});

test.describe('Schritte', () => {
  test('imports steps from a link (#steps=…)', async ({ app }) => {
    await app.evaluate(() => {
      location.hash = 'steps=2026-11-30_8421;2026-11-29_10203';
    });
    await expect(app.getByText('2 Tage übernommen · heute 8.421')).toBeVisible();
    await expect(app).toHaveURL(/\/$/); // the hash is removed again
    expect((await storedData(app)).steps).toEqual({ '2026-11-30': 8421, '2026-11-29': 10203 });
  });

  test('shows yesterday when only yesterday was imported', async ({ app }) => {
    await app.evaluate(() => {
      location.hash = 'steps=2026-11-29_3923';
    });
    await expect(app.getByText('1 Tag übernommen · 29.11. 3.923')).toBeVisible();
    await openTab(app, 'Schritte');
    await expect(app.locator('.card')).toContainText('Gestern 3.923');
  });

  test('enters and corrects steps by hand', async ({ app }) => {
    await openTab(app, 'Schritte');
    await app.getByRole('button', { name: 'Eintragen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Schritte' }).fill('7.500');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.locator('.card')).toContainText('7.500');
    expect((await storedData(app)).steps).toEqual({ '2026-11-30': 7500 });
  });

  test('explains how to set up the Shortcut', async ({ app }) => {
    await openTab(app, 'Schritte');
    await app.getByText('Kurzbefehl „Schritte holen“ einrichten').click();
    await expect(app.locator('details.help')).toContainText('Mit jedem wiederholen');
    await expect(app.locator('details.help')).toContainText('yyyy-MM-dd');
  });
});
