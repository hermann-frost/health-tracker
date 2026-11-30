import type { Page } from '@playwright/test';
import { expect, openTab, sheet, storedData, test, TODAY } from './fixtures';

interface NewFood {
  name: string;
  brand?: string;
  kcal: string;
}

/** Creates a food through the form in "Ernährung → Lebensmittel". */
async function createFood(app: Page, food: NewFood): Promise<void> {
  await app.getByRole('button', { name: 'Neu' }).click();
  const form = sheet(app);
  await form.getByRole('textbox', { name: 'Name', exact: true }).fill(food.name);
  if (food.brand) await form.getByRole('combobox', { name: 'Marke (optional)' }).fill(food.brand);
  await form.locator('#fe-k').fill(food.kcal);
  await form.getByRole('button', { name: 'Speichern' }).click();
}

type StoredFood = { name: string; brand?: string; k: number };

test.describe('Ernährung', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
  });

  test('water: type an amount, add and subtract it', async ({ app }) => {
    const water = app.getByRole('region', { name: 'Wasser' });
    const amount = app.getByRole('textbox', { name: /Wasser/ });
    await expect(water).toContainText('0 / 1,5 l');

    await amount.fill('500');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await expect(water).toContainText('0,5 / 1,5 l');

    await amount.fill('330');
    await amount.press('Enter');
    await expect(water).toContainText('0,83 / 1,5 l');

    await amount.fill('200');
    await app.getByRole('button', { name: 'Menge abziehen' }).click();
    await expect(water).toContainText('0,63 / 1,5 l');

    const data = await storedData(app);
    expect((data.days![TODAY] as { w: number }).w).toBe(630);
  });

  test('water has no glass buttons', async ({ app }) => {
    await expect(app.locator('.water button')).toHaveCount(2);
  });

  test('log a food from the sample library and undo removing it', async ({ app }) => {
    await app.getByRole('button', { name: 'Beispiele laden' }).first().click();
    await app.getByRole('button', { name: 'Frühstück: hinzufügen' }).click();
    await sheet(app).getByRole('searchbox').fill('Apfel');
    await expect(sheet(app).getByRole('heading', { name: 'Frühstück hinzufügen' })).toBeVisible();
    await sheet(app).getByRole('list').getByRole('button', { name: /Apfel/ }).click();
    await expect(sheet(app)).toContainText('81 kcal');
    await sheet(app).getByRole('button', { name: 'Hinzufügen' }).click();

    const breakfast = app.locator('.meal', { hasText: 'Frühstück' });
    await expect(breakfast).toContainText('Apfel');
    await expect(breakfast).toContainText('81 kcal');
    await expect(app.locator('.ring')).toContainText('2.119');

    await breakfast.getByRole('button', { name: /Apfel/ }).click();
    await sheet(app).getByRole('button', { name: 'Entfernen' }).click();
    await expect(breakfast).not.toContainText('Apfel');
    await app.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(breakfast).toContainText('Apfel');
  });
});

test.describe('Ernährung · Lebensmittel mit Marke', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
  });

  test('creates a food with name, brand and values per 100 g', async ({ app }) => {
    await app.getByRole('button', { name: 'Neu' }).click();
    const form = sheet(app);
    await form.getByRole('textbox', { name: 'Name', exact: true }).fill('Skyr natur');
    await form.getByRole('combobox', { name: 'Marke (optional)' }).fill('  Arla ');
    await form.locator('#fe-k').fill('63');
    await form.locator('#fe-p').fill('11');
    await form.locator('#fe-c').fill('4');
    await form.locator('#fe-s').fill('4');
    await form.locator('#fe-f').fill('0,2');
    await form.getByRole('button', { name: 'Speichern' }).click();

    await expect(app.getByText('Skyr natur (Arla) angelegt')).toBeVisible();
    const row = app.locator('main .row', { hasText: 'Skyr natur' });
    await expect(row.locator('.rs')).toContainText('Arla · pro 100 g');
    const foods = Object.values((await storedData(app)).foods!) as StoredFood[];
    expect(foods).toEqual([expect.objectContaining({ name: 'Skyr natur', brand: 'Arla', k: 63, f: 0.2 })]);

    // Editing shows the stored brand; removing it saves the food without brand.
    await row.click();
    await expect(form.getByRole('combobox', { name: 'Marke (optional)' })).toHaveValue('Arla');
    await form.getByRole('combobox', { name: 'Marke (optional)' }).fill('');
    await form.getByRole('button', { name: 'Speichern' }).click();
    const [edited] = Object.values((await storedData(app)).foods!) as StoredFood[];
    expect(edited).not.toHaveProperty('brand');
  });

  test('allows the same name with another brand, but not the same food twice', async ({ app }) => {
    await createFood(app, { name: 'Skyr natur', brand: 'Arla', kcal: '63' });
    await createFood(app, { name: 'Skyr natur', brand: 'Ehrmann', kcal: '65' });
    await expect(app.locator('main .row', { hasText: 'Skyr natur' })).toHaveCount(2);

    await createFood(app, { name: 'skyr  natur', brand: 'ARLA', kcal: '70' });
    await expect(app.getByText('„skyr natur (ARLA)“ gibt es schon')).toBeVisible();
    await expect(sheet(app)).toBeVisible();
    await sheet(app).getByRole('button', { name: 'Schließen' }).click();

    const foods = Object.values((await storedData(app)).foods!) as StoredFood[];
    expect(foods.map((f) => `${f.name}/${f.brand}`).sort()).toEqual([
      'Skyr natur/Arla',
      'Skyr natur/Ehrmann',
    ]);
  });

  test('finds foods by brand and suggests brands already used', async ({ app }) => {
    await createFood(app, { name: 'Skyr natur', brand: 'Arla', kcal: '63' });
    await createFood(app, { name: 'Skyr natur', brand: 'Ehrmann', kcal: '65' });
    await createFood(app, { name: 'Butter', brand: 'Arla', kcal: '740' });

    const search = app.getByRole('searchbox');
    await search.fill('ehrmann');
    await expect(app.locator('main .row')).toHaveCount(1);
    await expect(app.locator('main .row')).toContainText('Ehrmann');
    await search.fill('arla');
    await expect(app.locator('main .row')).toHaveCount(2);
    await search.fill('');

    await app.getByRole('button', { name: 'Neu' }).click();
    const suggestions = sheet(app).locator('#fe-brands option');
    await expect(suggestions).toHaveCount(2);
    expect(
      await suggestions.evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value)),
    ).toEqual(['Arla', 'Ehrmann']);
  });

  test('logs a branded food; the diary keeps name and brand', async ({ app }) => {
    await createFood(app, { name: 'Skyr natur', brand: 'Arla', kcal: '63' });
    await createFood(app, { name: 'Skyr natur', brand: 'Ehrmann', kcal: '65' });
    await app.getByRole('button', { name: 'Tagebuch' }).click();
    await app.getByRole('button', { name: 'Frühstück: hinzufügen' }).click();

    await sheet(app).getByRole('searchbox').fill('skyr arla');
    const results = sheet(app).getByRole('list').getByRole('button');
    await expect(results).toHaveCount(1);
    await results.click();
    await expect(sheet(app).getByRole('heading', { name: 'Skyr natur Arla' })).toBeVisible();
    await sheet(app).getByRole('button', { name: 'Hinzufügen' }).click();

    const breakfast = app.locator('.meal', { hasText: 'Frühstück' });
    await expect(breakfast.locator('.row')).toContainText('Skyr natur');
    await expect(breakfast.locator('.row .rs')).toContainText('Arla · 100 g');
    const day = (await storedData(app)).days![TODAY] as { entries: StoredFood[] };
    expect(day.entries).toEqual([expect.objectContaining({ name: 'Skyr natur', brand: 'Arla' })]);
  });
});
