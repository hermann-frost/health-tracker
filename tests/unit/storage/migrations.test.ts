import { describe, expect, it } from 'vitest';
import { migrateDocument, MIGRATIONS, UNVERSIONED, versionOf } from '../../../src/storage/migrations';
import { DATA_FORMAT_VERSION, normalizeData } from '../../../src/storage/schema';

/** A document as the app stored it in format version 3 (no saturated fat yet, no version field). */
function version3Document() {
  return {
    goals: { k: 1900 },
    prefs: { bp: false },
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
        pl: '',
        pg: 0,
        ts: 1,
      },
      f2: {
        name: 'Apfel',
        u: 'g',
        k: 54,
        f: 0.4,
        c: 11.4,
        s: 10.3,
        b: 2,
        p: 0.3,
        og: true,
        pl: 'Stück',
        pg: 150,
        ts: 1,
      },
    },
    dishes: {
      d1: {
        name: 'Skyr mit Apfel',
        n: 1,
        ts: 1,
        items: [
          {
            id: 'f1',
            name: 'Skyr natur',
            g: 200,
            u: 'g',
            per: { k: 0.63, f: 0.002, c: 0.04, s: 0.04, b: 0, p: 0.11, o: 0 },
          },
        ],
      },
    },
    days: {
      '2026-11-30': {
        date: '2026-11-30',
        w: 500,
        entries: [
          {
            id: 'e1',
            t: 'f',
            ref: 'f2',
            name: 'Apfel',
            q: 150,
            u: 'g',
            per: { k: 0.54, f: 0.004, c: 0.114, s: 0.103, b: 0.02, p: 0.003, o: 1 },
            m: 'b',
          },
        ],
      },
    },
    steps: { '2026-11-30': 8421 },
    weights: { k1: { date: '2026-11-30', time: '07:00', kg: 82.4, note: '' } },
  };
}

describe('migration steps', () => {
  it('form a gapless chain that ends at the current format version', () => {
    const targets = MIGRATIONS.map((step) => step.to);
    expect(targets).toEqual(targets.map((_, i) => UNVERSIONED + 1 + i));
    expect(targets.at(-1)).toBe(DATA_FORMAT_VERSION);
  });

  it('are documented', () => {
    for (const step of MIGRATIONS) expect(step.description.length, `step to v${step.to}`).toBeGreaterThan(20);
  });
});

describe('versionOf', () => {
  it('reads the version field', () => {
    expect(versionOf({ v: 4 })).toBe(4);
    expect(versionOf({ v: '2' })).toBe(2);
  });

  it('treats documents without a valid version as the last unversioned format', () => {
    for (const v of [undefined, null, 0, -1, 2.5, 'x']) expect(versionOf({ v })).toBe(UNVERSIONED);
  });
});

describe('migrateDocument', () => {
  it('upgrades version 3: saturated fat is 0 in foods, dish ingredients and diary entries', () => {
    const { doc, from, fromNewerVersion } = migrateDocument(version3Document());
    expect(from).toBe(3);
    expect(fromNewerVersion).toBe(false);
    expect(doc.v).toBe(DATA_FORMAT_VERSION);

    const data = normalizeData(doc);
    expect(Object.values(data.foods).map((food) => food.sf)).toEqual([0, 0]);
    expect(data.dishes.d1!.items[0]!.per.sf).toBe(0);
    expect(data.days['2026-11-30']!.entries[0]!.per.sf).toBe(0);
  });

  it('upgrades version 4: the fruit & vegetable switch becomes an amount per 100 g', () => {
    const data = normalizeData(migrateDocument(version3Document()).doc);
    expect(data.foods.f1!.o).toBe(0); // was og: false
    expect(data.foods.f2!.o).toBe(100); // was og: true
    for (const food of Object.values(data.foods)) expect(food).not.toHaveProperty('og');
    // diary snapshots already store the share per gram and stay as they are
    expect(data.days['2026-11-30']!.entries[0]!.per.o).toBe(1);
  });

  it('keeps everything else as it was', () => {
    const original = version3Document();
    const data = normalizeData(migrateDocument(original).doc);
    const { sf, o, ...skyr } = data.foods.f1!;
    expect(sf).toBe(0);
    expect(o).toBe(0);
    const { og: _switch, ...originalSkyr } = original.foods.f1;
    expect(skyr).toEqual(originalSkyr);
    const { sf: entrySf, ...entryPer } = data.days['2026-11-30']!.entries[0]!.per;
    expect(entrySf).toBe(0);
    expect(entryPer).toEqual(original.days['2026-11-30'].entries[0]!.per);
    expect(data.steps).toEqual(original.steps);
    expect(data.weights).toEqual(original.weights);
    expect(data.goals.k).toBe(1900);
    expect(data.prefs.bp).toBe(false);
  });

  it('does not change its input', () => {
    const original = version3Document();
    const copy = structuredClone(original);
    migrateDocument(original);
    expect(original).toEqual(copy);
  });

  it('leaves documents in the current format unchanged', () => {
    const current = migrateDocument(version3Document()).doc;
    expect(migrateDocument(current)).toEqual({
      doc: current,
      from: DATA_FORMAT_VERSION,
      fromNewerVersion: false,
    });
  });

  it('handles partial and broken documents without adding fields', () => {
    expect(migrateDocument({ steps: { '2026-11-30': 1 } }).doc).toEqual({
      steps: { '2026-11-30': 1 },
      v: DATA_FORMAT_VERSION,
    });
    const broken = {
      foods: { a: 'junk' },
      dishes: { d: { name: 'no items' } },
      days: { x: { entries: ['junk', { name: 'no per' }] } },
    };
    expect(migrateDocument(broken).doc).toEqual({ ...broken, v: DATA_FORMAT_VERSION });
  });

  it('leaves documents of a newer app version untouched and says so', () => {
    const newer = { v: DATA_FORMAT_VERSION + 1, foods: {} };
    expect(migrateDocument(newer)).toEqual({
      doc: newer,
      from: DATA_FORMAT_VERSION + 1,
      fromNewerVersion: true,
    });
  });
});
