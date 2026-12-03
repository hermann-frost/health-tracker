import { expect, openTab, sheet, storedData, test, TODAY } from './fixtures';

/**
 * Data saved by an earlier app version is upgraded on the first start of the new version:
 * foods saved before saturated fat existed get 0 and can then be edited.
 */
test.describe('Data migration', () => {
  /** What app version 0.1.0 stored: format 3, no version field, no saturated fat. */
  const version3 = {
    goals: { k: 2000 },
    foods: {
      f1: {
        name: 'Skyr natur',
        brand: 'Arla',
        u: 'g',
        k: 63,
        f: 0.2,
        c: 4,
        s: 4,
        b: 0,
        p: 11,
        og: false,
        pl: 'Becher',
        pg: 450,
        ts: 1,
      },
    },
    days: {
      [TODAY]: {
        date: TODAY,
        w: 500,
        entries: [
          {
            id: 'e1',
            t: 'f',
            ref: 'f1',
            name: 'Skyr natur',
            brand: 'Arla',
            q: 450,
            u: 'g',
            per: { k: 0.63, f: 0.002, c: 0.04, s: 0.04, b: 0, p: 0.11, o: 0 },
            m: 'b',
          },
        ],
      },
    },
  };

  test.beforeEach(async ({ app }) => {
    await app.evaluate((doc) => localStorage.setItem('health-tracker-v1', JSON.stringify(doc)), version3);
    await app.reload();
  });

  test('existing foods and diary entries get 0 g saturated fat, everything else stays', async ({ app }) => {
    const data = await storedData(app);
    expect(data.v).toBe(5);
    const { og: _switch, ...skyr } = version3.foods.f1;
    expect(data.foods!.f1).toEqual({ ...skyr, sf: 0, o: 0 });
    const [entry] = (data.days![TODAY] as { entries: Array<{ per: Record<string, number> }> }).entries;
    expect(entry!.per).toEqual({ ...version3.days[TODAY]!.entries[0]!.per, sf: 0 });
    expect((data.goals as { k: number }).k).toBe(2000);

    await openTab(app, 'Ernährung');
    await expect(app.locator('.meal', { hasText: 'Frühstück' })).toContainText('Skyr natur');
    await expect(app.locator('.figs .macros > div', { hasText: /Fettsäuren/ }).locator('.mv')).toHaveText(
      '0 / 24 g',
    );
  });

  test('the migrated value can be edited like any other', async ({ app }) => {
    await openTab(app, 'Ernährung');
    await app.getByRole('button', { name: 'Lebensmittel', exact: true }).click();
    await app.locator('main .row', { hasText: 'Skyr natur' }).click();
    await expect(sheet(app).locator('#fe-sf')).toHaveValue('0');
    await sheet(app).locator('#fe-sf').fill('0,1');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();
    expect(((await storedData(app)).foods!.f1 as { sf: number }).sf).toBe(0.1);
  });
});
