import { expect, openTab, sheet, storedData, test } from './fixtures';

test.describe('Sport', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Sport');
    await app.getByRole('button', { name: 'Einheit' }).click();
  });

  test('offers only running, cycling, swimming and strength training', async ({ app }) => {
    const types = sheet(app).locator('[data-act=woType]');
    await expect(types).toHaveText(['Laufen', 'Radfahren', 'Schwimmen', 'Krafttraining']);
  });

  test('has no preset durations; the duration is typed', async ({ app }) => {
    for (const preset of ['20', '30', '45', '60']) {
      await expect(sheet(app).getByRole('button', { name: preset, exact: true })).toHaveCount(0);
    }
    await expect(sheet(app).getByRole('textbox', { name: 'Dauer' })).toHaveValue('');
  });

  test('saves a run and shows the pace', async ({ app }) => {
    await sheet(app).getByRole('textbox', { name: 'Dauer' }).fill('42');
    await sheet(app).getByRole('textbox', { name: 'Distanz' }).fill('8,2');
    await expect(sheet(app)).toContainText('5:07 /km');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();

    await expect(app.locator('.card')).toContainText('42');
    await expect(app.locator('.card')).toContainText('8,2 km');
    const workouts = Object.values((await storedData(app)).workouts!);
    expect(workouts).toEqual([
      expect.objectContaining({ type: 'run', dur: 42, dist: 8.2, date: '2026-11-30' }),
    ]);
  });

  test('strength training has no distance', async ({ app }) => {
    await sheet(app).getByRole('button', { name: 'Krafttraining' }).click();
    await expect(sheet(app).getByRole('textbox', { name: 'Distanz' })).toHaveCount(0);
  });

  test('requires a duration', async ({ app }) => {
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.getByRole('status')).toContainText('Dauer');
    await expect(sheet(app)).toBeVisible();
  });
});
