import type { Page } from '@playwright/test';
import { expect, openTab, sheet, storedData, test, TODAY } from './fixtures';

interface NewFood {
  name: string;
  brand?: string;
  kcal: string;
  fat?: string;
  saturatedFat?: string;
}

/** Creates a food through the form in "Ernährung → Lebensmittel". */
async function createFood(app: Page, food: NewFood): Promise<void> {
  await app.getByRole('button', { name: 'Neu' }).click();
  const form = sheet(app);
  await form.getByRole('textbox', { name: 'Name', exact: true }).fill(food.name);
  if (food.brand) await form.getByRole('combobox', { name: 'Marke (optional)' }).fill(food.brand);
  await form.locator('#fe-k').fill(food.kcal);
  if (food.fat) await form.locator('#fe-f').fill(food.fat);
  if (food.saturatedFat) await form.locator('#fe-sf').fill(food.saturatedFat);
  await form.getByRole('button', { name: 'Speichern' }).click();
}

/** Adds `grams` of a food to a meal of today's diary. */
async function logFood(app: Page, meal: string, query: string, grams: string): Promise<void> {
  await app.getByRole('button', { name: `${meal}: hinzufügen` }).click();
  await sheet(app).getByRole('searchbox').fill(query);
  await sheet(app).getByRole('list').getByRole('button').first().click();
  const inGrams = sheet(app).locator('[data-act=unit][data-u=g]'); // only foods with a portion
  if (await inGrams.count()) await inGrams.click();
  await sheet(app).getByRole('textbox', { name: 'Menge' }).fill(grams);
  await sheet(app).getByRole('button', { name: 'Hinzufügen' }).click();
}

type StoredFood = { name: string; brand?: string; k: number; f: number; sf: number };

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
    await expect(app.getByRole('region', { name: 'Wasser' }).getByRole('button')).toHaveCount(2);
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
    await expect(app.getByRole('region', { name: 'Kalorien' })).toContainText('2.119 übrig');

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

test.describe('Ernährung · gesättigte Fettsäuren', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
  });

  test('are entered below fat, like sugar below carbohydrates', async ({ app }) => {
    await app.getByRole('button', { name: 'Neu' }).click();
    const rows = sheet(app).locator('.label .r');
    await expect(rows.locator('span:first-child')).toHaveText([
      'Energie',
      'Fett',
      'davon gesättigte Fettsäuren',
      'Kohlenhydrate',
      'davon Zucker',
      'Ballaststoffe',
      'Eiweiß (Protein)',
    ]);
    await expect(rows.filter({ hasText: 'davon gesättigte Fettsäuren' })).toHaveClass(/\bin\b/);
  });

  test('are stored with the food and cannot exceed the fat', async ({ app }) => {
    await app.getByRole('button', { name: 'Neu' }).click();
    const form = sheet(app);
    await form.getByRole('textbox', { name: 'Name', exact: true }).fill('Butter');
    await form.locator('#fe-k').fill('741');
    await form.locator('#fe-f').fill('83');
    await form.locator('#fe-sf').fill('90');
    await expect(form.locator('#fe-hint')).toContainText('nicht mehr sein');
    await form.locator('#fe-sf').fill('52');
    await expect(form.locator('#fe-hint')).not.toContainText('nicht mehr sein');
    await form.getByRole('button', { name: 'Speichern' }).click();

    const foods = Object.values((await storedData(app)).foods!) as StoredFood[];
    expect(foods).toEqual([expect.objectContaining({ name: 'Butter', f: 83, sf: 52 })]);
    await app.locator('main .row', { hasText: 'Butter' }).click();
    await expect(sheet(app).locator('#fe-sf')).toHaveValue('52');
  });

  test('count toward the daily limit in the diary and the trend', async ({ app }) => {
    await createFood(app, { name: 'Butter', kcal: '741', fat: '83', saturatedFat: '52' });
    await app.getByRole('button', { name: 'Tagebuch' }).click();
    await logFood(app, 'Frühstück', 'butter', '20');

    const figure = app.locator('.figs .macros > div', { hasText: /Ges\. Fett/ });
    await expect(figure.locator('.mv')).toHaveText('10 / 24 g');
    await logFood(app, 'Mittagessen', 'butter', '30');
    await expect(figure.locator('.mv')).toHaveText('26 / 24 g');
    await expect(figure.locator('.mv')).toHaveClass(/warn/);

    await app.getByRole('button', { name: 'Verlauf' }).click();
    await app.getByRole('button', { name: 'Ges. Fettsäuren' }).click();
    await expect(app.locator('.stats')).toContainText('26 g');
    await expect(app.locator('.stats')).toContainText('höchstens 24 g');
  });
});

test.describe('Ernährung · Mahlzeiten ein- und ausklappen', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Beispiele laden' }).first().click();
    await logFood(app, 'Frühstück', 'apfel', '150');
  });

  test('collapses and expands a meal; the choice is remembered', async ({ app }) => {
    const toggle = app.getByRole('button', { name: 'Frühstück', exact: true });
    const breakfast = app.locator('.meal', { has: toggle });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(breakfast.getByRole('listitem')).toHaveCount(1);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(breakfast.getByRole('listitem')).toHaveCount(0);
    await expect(breakfast.locator('.mk')).toHaveText('81 kcal'); // the total stays visible

    await app.reload();
    await openTab(app, 'Ernährung');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await storedData(app)).prefs).toMatchObject({ collapsedMeals: ['b'] });

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(breakfast.getByRole('listitem')).toHaveCount(1);
  });

  test('adding to a collapsed meal expands it', async ({ app }) => {
    const toggle = app.getByRole('button', { name: 'Frühstück', exact: true });
    await toggle.click();
    await logFood(app, 'Frühstück', 'banane', '120');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(app.locator('.meal', { has: toggle }).getByRole('listitem')).toHaveCount(2);
  });

  test('other meals are not affected', async ({ app }) => {
    await app.getByRole('button', { name: 'Frühstück', exact: true }).click();
    await expect(app.getByRole('button', { name: 'Mittagessen', exact: true })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});

test.describe('Ernährung · Einträge nachträglich aktualisieren', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await createFood(app, { name: 'Butter', kcal: '741', fat: '83' });
    await app.getByRole('button', { name: 'Tagebuch' }).click();
    await logFood(app, 'Frühstück', 'butter', '20');
  });

  const editFood = async (app: Page, values: Record<string, string>) => {
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await app.locator('main .row', { hasText: 'Butter' }).click();
    for (const [id, value] of Object.entries(values)) await sheet(app).locator(`#fe-${id}`).fill(value);
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    await app.getByRole('button', { name: 'Tagebuch' }).click();
  };
  const openEntry = (app: Page) =>
    app
      .locator('.meal', { hasText: 'Frühstück' })
      .getByRole('button', { name: /Butter/ })
      .click();
  const refreshButton = (app: Page) => sheet(app).getByRole('button', { name: 'Aktuelle Werte übernehmen' });

  test('an entry keeps its values until you take over the changed food values', async ({ app }) => {
    await editFood(app, { sf: '52' });
    const figure = app.locator('.figs .macros > div', { hasText: /Ges\. Fett/ });
    await expect(figure.locator('.mv')).toHaveText('0 / 24 g'); // history is not changed silently

    await openEntry(app);
    await expect(sheet(app)).toContainText('wurde seit dem Eintragen geändert');
    await refreshButton(app).click();
    await expect(sheet(app).locator('#amtl')).toContainText('davon gesättigte Fettsäuren10,4 g');
    await expect(sheet(app).locator('#amt')).toHaveValue('20'); // the amount stays the same
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();

    await expect(figure.locator('.mv')).toHaveText('10 / 24 g');
    const day = (await storedData(app)).days![TODAY] as {
      entries: Array<{ q: number; per: { sf: number } }>;
    };
    expect(day.entries[0]!.q).toBe(20);
    expect(day.entries[0]!.per.sf).toBeCloseTo(0.52);

    await openEntry(app);
    await expect(refreshButton(app)).toHaveCount(0);
  });

  test('closing without saving keeps the old values', async ({ app }) => {
    await editFood(app, { sf: '52' });
    await openEntry(app);
    await refreshButton(app).click();
    await sheet(app).getByRole('button', { name: 'Schließen' }).click();
    const day = (await storedData(app)).days![TODAY] as { entries: Array<{ per: { sf: number } }> };
    expect(day.entries[0]!.per.sf).toBe(0);
  });

  test('is not offered when nothing has changed or the food was deleted', async ({ app }) => {
    await openEntry(app);
    await expect(refreshButton(app)).toHaveCount(0);
    await sheet(app).getByRole('button', { name: 'Schließen' }).click();

    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await app.locator('main .row', { hasText: 'Butter' }).click();
    await sheet(app).getByRole('button', { name: 'Löschen' }).click();
    await sheet(app).getByRole('button', { name: 'Wirklich löschen?' }).click();
    await app.getByRole('button', { name: 'Tagebuch' }).click();
    await openEntry(app);
    await expect(sheet(app)).not.toContainText('wurde seit dem Eintragen geändert');
  });
});

test.describe('Ernährung · Kalorien und Supps', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
  });

  test('calories are shown like the other figures, below water and above the macros', async ({ app }) => {
    await expect(app.locator('main svg circle')).toHaveCount(0); // no ring chart any more
    const water = app.getByRole('region', { name: 'Wasser' });
    const calories = app.getByRole('region', { name: 'Kalorien' });
    await expect(calories).toContainText('0 / 2.200 kcal');
    await expect(calories).toContainText('2.200 übrig');
    const top = async (locator: typeof water) => (await locator.boundingBox())!.y;
    const macros = app.locator('.figs');
    expect(await top(water)).toBeLessThan(await top(calories));
    expect(await top(calories)).toBeLessThan(await top(macros));
  });

  test('calories above the goal are marked', async ({ app }) => {
    await app.getByRole('button', { name: 'Beispiele laden' }).first().click();
    await logFood(app, 'Abendessen', 'olivenöl', '290'); // 2.401 kcal
    const calories = app.getByRole('region', { name: 'Kalorien' });
    await expect(calories).toContainText('201 zu viel');
    await expect(calories.locator('.mv')).toHaveClass(/warn/);
  });

  test('supps are ticked off for morning and evening, per day', async ({ app }) => {
    const supps = app.getByRole('region', { name: 'Supps' });
    const morning = supps.getByRole('button', { name: 'Morgens' });
    const evening = supps.getByRole('button', { name: 'Abends' });
    await expect(morning).toHaveAttribute('aria-pressed', 'false');
    await expect(evening).toHaveAttribute('aria-pressed', 'false');

    await morning.click();
    await expect(morning).toHaveAttribute('aria-pressed', 'true');
    await expect(evening).toHaveAttribute('aria-pressed', 'false');
    expect(((await storedData(app)).days![TODAY] as { supps: string[] }).supps).toEqual(['am']);

    await app.reload();
    await openTab(app, 'Ernährung');
    await expect(morning).toHaveAttribute('aria-pressed', 'true');

    // Another day has its own marks.
    await app.getByRole('button', { name: /^Dienstag, 1\. Dezember/ }).click();
    await expect(morning).toHaveAttribute('aria-pressed', 'false');
    await app.getByRole('button', { name: 'Zu heute' }).click();

    await morning.click();
    await expect(morning).toHaveAttribute('aria-pressed', 'false');
    expect((await storedData(app)).days![TODAY]).not.toHaveProperty('supps');
  });

  test('ticking supps keeps water and entries of the day', async ({ app }) => {
    await app.getByRole('textbox', { name: /Wasser/ }).fill('500');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await app.getByRole('region', { name: 'Supps' }).getByRole('button', { name: 'Abends' }).click();
    await app.getByRole('textbox', { name: /Wasser/ }).fill('250');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    const day = (await storedData(app)).days![TODAY] as { w: number; supps: string[] };
    expect(day).toMatchObject({ w: 750, supps: ['pm'] });
  });
});

test.describe('Ernährung · Übersicht des Tages', () => {
  test.beforeEach(async ({ app }) => {
    await openTab(app, 'Ernährung');
  });

  const top = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.y;
  const figure = (app: Page, label: RegExp) => app.locator('.figs .macros > div', { hasText: label });

  test('shows water, calories, macros, fruit & vegetables, limits and supps in this order', async ({
    app,
  }) => {
    const order = [
      app.getByRole('region', { name: 'Wasser' }),
      app.getByRole('region', { name: 'Kalorien' }),
      figure(app, /^(Kohlenhydrate|KH)/),
      figure(app, /Obst & Gemüse/),
      figure(app, /Zucker/),
      app.getByRole('region', { name: 'Supps' }),
      app.locator('.meal').first(),
    ];
    for (let i = 1; i < order.length; i++)
      expect(await top(order[i - 1]!)).toBeLessThan(await top(order[i]!));

    const rows = app.locator('.figs .macros');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('.ml')).toHaveText([/^(Kohlenhydrate|KH)/, /Protein/, /Fett/]);
    await expect(rows.nth(1).locator('.ml')).toHaveText([/Obst & Gemüse/]);
    await expect(rows.nth(2).locator('.ml')).toHaveText([/Zucker/, /Ballastst/, /Ges\. Fett/]);
  });

  test('the water field starts with 100 ml, so + and − work right away', async ({ app }) => {
    const water = app.getByRole('region', { name: 'Wasser' });
    const amount = app.getByRole('textbox', { name: /Wasser/ });
    await expect(amount).toHaveValue('100');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await expect(water).toContainText('0,2 / 1,5 l');
    await app.getByRole('button', { name: 'Menge abziehen' }).click();
    await expect(water).toContainText('0,1 / 1,5 l');

    // A typed amount replaces the 100 and stays for the next taps.
    await amount.fill('250');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await expect(amount).toHaveValue('250');
    await app.getByRole('button', { name: 'Menge hinzufügen' }).click();
    await expect(water).toContainText('0,6 / 1,5 l');
  });
});

test.describe('Ernährung · Obst & Gemüse-Anteil', () => {
  test('a ready meal counts only with its share of fruit & vegetables', async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await app.getByRole('button', { name: 'Neu' }).click();
    const form = sheet(app);
    await form.getByRole('textbox', { name: 'Name', exact: true }).fill('Tortellini-Pfanne');
    await form.getByRole('combobox', { name: 'Marke (optional)' }).fill('FRoSTA');
    await form.locator('#fe-k').fill('120');

    const share = form.getByRole('textbox', { name: /Davon Obst & Gemüse/ });
    await expect(share).toHaveCount(0); // only after switching on
    await form.getByRole('button', { name: /Zählt zu Obst & Gemüse/ }).click();
    await expect(share).toHaveValue('100'); // the full amount by default
    expect((await share.boundingBox())!.width).toBeGreaterThanOrEqual(80); // readable, not squeezed
    await share.fill('22');
    await form.getByRole('button', { name: 'Speichern' }).click();

    const foods = Object.values((await storedData(app)).foods!) as Array<{ name: string; o: number }>;
    expect(foods).toEqual([expect.objectContaining({ name: 'Tortellini-Pfanne', o: 22 })]);

    await app.getByRole('button', { name: 'Tagebuch' }).click();
    await logFood(app, 'Mittagessen', 'tortellini', '400');
    await expect(app.locator('.figs .macros > div', { hasText: /Obst & Gemüse/ }).locator('.mv')).toHaveText(
      '88 / 550 g',
    );
  });

  test('more than 100 g per 100 g is pointed out', async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await app.getByRole('button', { name: 'Neu' }).click();
    await sheet(app)
      .getByRole('button', { name: /Zählt zu Obst & Gemüse/ })
      .click();
    await sheet(app)
      .getByRole('textbox', { name: /Davon Obst & Gemüse/ })
      .fill('140');
    await expect(sheet(app).locator('#fe-hint')).toContainText('höchstens 100 g');
  });
});

test.describe('Ernährung · Suche beim Eintragen', () => {
  test('the sheet fills the visible area and does not move while the results change', async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Beispiele laden' }).first().click();
    await app.getByRole('button', { name: 'Frühstück: hinzufügen' }).click();

    const visible = await app.evaluate(() => window.visualViewport!.height);
    const box = await app.locator('#sheet').boundingBox();
    expect(Math.abs(box!.height - visible)).toBeLessThanOrEqual(1);

    await app.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const search = sheet(app).getByRole('searchbox');
    const before = await search.boundingBox();
    await search.fill('brokkoli');
    await expect(sheet(app).getByRole('list').getByRole('button')).toHaveCount(1);
    const after = await search.boundingBox();
    expect(after!.y).toBe(before!.y);
  });
});
