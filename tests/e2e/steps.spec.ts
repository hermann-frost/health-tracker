import { expect, openTab, sheet, storedData, test } from './fixtures';

test.describe('Schritte', () => {
  test('imports steps from the Shortcut link (#steps=…)', async ({ app }) => {
    await app.evaluate(() => {
      location.hash = 'steps=2026-11-30_8421;2026-11-29_10203;2026-11-28_6400';
    });
    await expect(app.getByText('Schritte aktualisiert: heute 8.421')).toBeVisible();
    await expect(app).toHaveURL(/\/$/); // the hash is removed again
    expect((await storedData(app)).steps).toEqual({
      '2026-11-30': 8421,
      '2026-11-29': 10203,
      '2026-11-28': 6400,
    });

    await openTab(app, 'Schritte');
    await expect(app.locator('main')).toContainText('8.421');
    await expect(app.locator('.stats')).toContainText('25.024'); // total
  });

  test('imports steps from pasted text', async ({ app }) => {
    await openTab(app, 'Schritte');
    await app.getByRole('button', { name: 'Aus Health' }).click();
    await sheet(app)
      .getByRole('textbox', { name: 'Text einfügen' })
      .fill('28.11.2026, 00:00 8.432\n29.11.2026 9001');
    await sheet(app).getByRole('button', { name: '2 Tage übernehmen' }).click();
    await expect(app.getByText('2 Tage übernommen')).toBeVisible();
    expect((await storedData(app)).steps).toEqual({ '2026-11-28': 8432, '2026-11-29': 9001 });
  });

  test('enters and corrects steps by hand', async ({ app }) => {
    await openTab(app, 'Schritte');
    await app.getByRole('button', { name: 'Eintragen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Schritte' }).fill('7.500');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.locator('.card')).toContainText('7.500');
    expect((await storedData(app)).steps).toEqual({ '2026-11-30': 7500 });
  });
});
