import { expect, openTab, sheet, storedData, test } from './fixtures';

test.describe('Körper', () => {
  test('records weight and shows the BMI once the height is set', async ({ app }) => {
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Wiegen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Gewicht' }).fill('82,4');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.locator('.card .big')).toHaveText('82,4 kg');

    await openTab(app, 'Übersicht');
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    await app.getByRole('textbox', { name: 'Körpergröße' }).fill('181');
    await app.getByRole('button', { name: 'Ziele speichern' }).click();
    await openTab(app, 'Körper');
    await expect(app.locator('.card')).toContainText('BMI 25,2');
  });

  test('rejects implausible weights', async ({ app }) => {
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Wiegen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Gewicht' }).fill('8');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.getByRole('status')).toContainText('zwischen 20 und 400 kg');
  });

  test('records blood pressure and classifies it', async ({ app }) => {
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Blutdruck' }).click();
    await app.getByRole('button', { name: 'Messen' }).click();
    const form = sheet(app);
    await form.getByRole('textbox', { name: 'Systolisch' }).fill('138');
    await form.getByRole('textbox', { name: 'Diastolisch' }).fill('86');
    await form.getByRole('textbox', { name: 'Puls' }).fill('64');
    await form.getByRole('button', { name: 'links' }).click();
    await form.getByRole('button', { name: 'Speichern' }).click();

    await expect(app.locator('.card .big')).toHaveText('138/86 mmHg');
    await expect(app.locator('.card')).toContainText('ab 135/85');
    const readings = Object.values((await storedData(app)).bp!);
    expect(readings).toEqual([expect.objectContaining({ sys: 138, dia: 86, pulse: 64, arm: 'l' })]);
  });

  test('rejects a diastolic value above the systolic one', async ({ app }) => {
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Blutdruck' }).click();
    await app.getByRole('button', { name: 'Messen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Systolisch' }).fill('80');
    await sheet(app).getByRole('textbox', { name: 'Diastolisch' }).fill('120');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await expect(app.getByRole('status')).toContainText('obere Wert muss größer sein');
  });
});
