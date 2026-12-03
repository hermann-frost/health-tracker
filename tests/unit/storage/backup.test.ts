import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '../../../src/domain/goals';
import { MAX_BRAND_LENGTH, MAX_NAME_LENGTH } from '../../../src/domain/nutrition';
import { applyBackup, BACKUP_APP_ID, createBackup, parseBackup } from '../../../src/storage/backup';
import { type AppData, createEmptyData, DATA_FORMAT_VERSION } from '../../../src/storage/schema';
import { Store } from '../../../src/storage/Store';

const APPLE_PER_GRAM = { k: 0.54, f: 0.004, sf: 0.001, c: 0.114, s: 0.103, b: 0.02, p: 0.003, o: 1 };
const SKYR_PER_GRAM = { k: 0.63, f: 0.002, sf: 0.001, c: 0.04, s: 0.04, b: 0, p: 0.11, o: 0 };

/** One record of every kind, including a branded food and its snapshots. */
function sampleData(): AppData {
  const data = createEmptyData();
  data.goals.k = 1900;
  data.prefs.bp = false;
  data.prefs.collapsedMeals = ['l'];
  data.foods.f1 = {
    name: 'Apfel',
    u: 'g',
    k: 54,
    f: 0.4,
    sf: 0.1,
    c: 11.4,
    s: 10.3,
    b: 2,
    p: 0.3,
    o: 100,
    pl: 'Stück',
    pg: 150,
    ts: 1,
  };
  data.foods.f2 = {
    name: 'Skyr natur',
    brand: 'Arla',
    u: 'g',
    k: 63,
    f: 0.2,
    sf: 0.1,
    c: 4,
    s: 4,
    b: 0,
    p: 11,
    o: 0,
    pl: 'Becher',
    pg: 450,
    ts: 2,
  };
  data.dishes.d1 = {
    name: 'Skyr mit Apfel',
    n: 2,
    ts: 1,
    items: [
      { id: 'f1', name: 'Apfel', g: 300, u: 'g', per: APPLE_PER_GRAM },
      { id: 'f2', name: 'Skyr natur', brand: 'Arla', g: 450, u: 'g', per: SKYR_PER_GRAM },
    ],
  };
  data.days['2026-11-30'] = {
    date: '2026-11-30',
    w: 750,
    supps: ['am', 'pm'],
    entries: [
      {
        id: 'e1',
        t: 'f',
        ref: 'f1',
        name: 'Apfel',
        q: 150,
        u: 'g',
        per: APPLE_PER_GRAM,
        m: 'b',
        pl: 'Stück',
        pg: 150,
      },
      {
        id: 'e2',
        t: 'f',
        ref: 'f2',
        name: 'Skyr natur',
        brand: 'Arla',
        q: 200,
        u: 'g',
        per: SKYR_PER_GRAM,
        m: 'b',
      },
    ],
  };
  data.steps['2026-11-30'] = 8421;
  data.workouts.w1 = {
    type: 'run',
    date: '2026-11-30',
    time: '18:00',
    dur: 42,
    dist: 8.2,
    kcal: '',
    int: 'm',
    note: '',
  };
  data.weights.k1 = { date: '2026-11-30', time: '07:00', kg: 82.4, note: 'nüchtern' };
  data.bp.b1 = { date: '2026-11-30', time: '07:10', sys: 128, dia: 82, pulse: 64, arm: 'l', note: '' };
  return data;
}

describe('createBackup', () => {
  it('creates one JSON file named after the day', () => {
    const { fileName, json } = createBackup(sampleData(), new Date(2026, 10, 30, 21, 0));
    expect(fileName).toBe('health-backup-2026-11-30.json');
    const doc = JSON.parse(json);
    expect(doc.app).toBe(BACKUP_APP_ID);
    expect(doc.v).toBe(DATA_FORMAT_VERSION);
    expect(doc.weights.k1.kg).toBe(82.4);
  });
});

describe('parseBackup', () => {
  it('round-trips all data unchanged', () => {
    const data = sampleData();
    const parsed = parseBackup(createBackup(data).json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.content).toEqual(data);
    expect(parsed.count).toBe(8);
  });

  it('rejects invalid JSON and unrelated documents', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: 'invalidJson' });
    expect(parseBackup('[1,2]')).toEqual({ ok: false, error: 'invalidFormat' });
    expect(parseBackup('{"hello":"world"}')).toEqual({ ok: false, error: 'invalidFormat' });
  });

  it('migrates backups of earlier versions: saturated fat starts at 0', () => {
    const version3 = {
      app: 'health-tracker',
      v: 3,
      foods: { f1: { name: 'Skyr natur', k: 63, f: 0.2, c: 4, s: 4, p: 11 } },
      days: {
        '2026-11-30': {
          entries: [{ id: 'e1', ref: 'f1', name: 'Skyr natur', q: 100, per: { k: 0.63, f: 0.002 } }],
        },
      },
    };
    const parsed = parseBackup(JSON.stringify(version3));
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.content.foods!.f1).toMatchObject({ k: 63, f: 0.2, sf: 0 });
    expect(parsed.content.days!['2026-11-30']!.entries[0]!.per).toMatchObject({ k: 0.63, sf: 0 });
  });

  it('rejects backups of a newer app version', () => {
    expect(parseBackup(JSON.stringify({ v: DATA_FORMAT_VERSION + 1, steps: {} }))).toEqual({
      ok: false,
      error: 'newerVersion',
    });
  });

  it('accepts backups of the earlier single-file app (no app id)', () => {
    const parsed = parseBackup(JSON.stringify({ v: 2, steps: { '2026-11-01': 7000 } }));
    expect(parsed).toEqual({ ok: true, content: { steps: { '2026-11-01': 7000 } }, count: 1 });
  });

  it('drops invalid records, unsafe ids and unknown fields', () => {
    const json = JSON.stringify({
      foods: {
        ok: { name: 'Brot', k: '250', extra: '<script>' },
        noName: { k: 1 },
        __proto__: { name: 'evil' },
        'a/b': { name: 'path' },
      },
      days: {
        'not-a-date': { entries: [] },
        '2026-11-30': { entries: [{ q: 1, m: 'x', per: { k: 'NaN' } }, 'junk'] },
      },
      steps: { '2026-11-30': 8000, x: 1, '2026-11-29': 9_999_999 },
      workouts: {
        w1: { type: 'chess', date: '2026-11-30', dur: '30', int: 'max' },
        w2: { date: 'yesterday' },
      },
      weights: { k1: { date: '2026-11-30', kg: 0 } },
      bp: { b1: { date: '2026-11-30', sys: '128,4', dia: 82, pulse: 'abc', arm: 'x', time: '7 Uhr' } },
    });
    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { content } = parsed;
    expect(Object.keys(content.foods!)).toEqual(['ok']);
    expect(content.foods!.ok).not.toHaveProperty('extra');
    expect(content.foods!.ok!.k).toBe(250);
    expect(Object.getPrototypeOf(content.foods)).toBe(Object.prototype);
    expect(Object.keys(content.days!)).toEqual(['2026-11-30']);
    expect(content.days!['2026-11-30']!.entries).toHaveLength(1);
    expect(content.days!['2026-11-30']!.entries[0]!.m).toBe('s');
    expect(content.steps).toEqual({ '2026-11-30': 8000 });
    expect(content.workouts).toEqual({
      w1: { type: 'other', date: '2026-11-30', time: '', dur: 30, dist: '', kcal: '', int: '', note: '' },
    });
    expect(content.weights).toEqual({});
    expect(content.bp!.b1).toEqual({
      date: '2026-11-30',
      time: '',
      sys: 128,
      dia: 82,
      pulse: '',
      arm: '',
      note: '',
    });
  });

  it('keeps brands of foods, diary entries and dish ingredients, and drops empty ones', () => {
    const json = JSON.stringify({
      foods: {
        a: { name: ' Skyr natur ', brand: '  Arla  Foods ' },
        b: { name: 'Apfel', brand: '   ' },
        c: { name: 'Brot', brand: 42 },
        blank: { name: '   ', brand: 'Arla' },
      },
      dishes: {
        d: {
          name: 'Bowl',
          items: [
            { id: 'a', name: 'Skyr natur', brand: 'Arla', g: 100 },
            { id: 'b', name: 'Apfel', brand: '' },
          ],
        },
      },
      days: {
        '2026-11-30': {
          entries: [
            { name: 'Skyr natur', brand: 'Arla', q: 1 },
            { name: 'Apfel', q: 1 },
          ],
        },
      },
    });
    const parsed = parseBackup(json);
    if (!parsed.ok) throw new Error('expected ok');
    const { foods, dishes, days } = parsed.content;
    expect(Object.keys(foods!)).toEqual(['a', 'b', 'c']);
    expect(foods!.a).toMatchObject({ name: 'Skyr natur', brand: 'Arla Foods' });
    expect(foods!.b).not.toHaveProperty('brand');
    expect(foods!.c!.brand).toBe('42');
    expect(dishes!.d!.items.map((item) => item.brand)).toEqual(['Arla', undefined]);
    expect(dishes!.d!.items[1]).not.toHaveProperty('brand');
    expect(days!['2026-11-30']!.entries.map((entry) => entry.brand)).toEqual(['Arla', undefined]);
  });

  it('keeps brands of foods, diary entries and dish ingredients, and drops empty ones', () => {
    const json = JSON.stringify({
      foods: {
        a: { name: ' Skyr natur ', brand: '  Arla  Foods ' },
        b: { name: 'Apfel', brand: '   ' },
        c: { name: 'Brot', brand: 42 },
        blank: { name: '   ', brand: 'Arla' },
      },
      dishes: {
        d: {
          name: 'Bowl',
          items: [
            { id: 'a', name: 'Skyr natur', brand: 'Arla', g: 100 },
            { id: 'b', name: 'Apfel', brand: '' },
          ],
        },
      },
      days: {
        '2026-11-30': {
          entries: [
            { name: 'Skyr natur', brand: 'Arla', q: 1 },
            { name: 'Apfel', q: 1 },
          ],
        },
      },
    });
    const parsed = parseBackup(json);
    if (!parsed.ok) throw new Error('expected ok');
    const { foods, dishes, days } = parsed.content;
    expect(Object.keys(foods!)).toEqual(['a', 'b', 'c']);
    expect(foods!.a).toMatchObject({ name: 'Skyr natur', brand: 'Arla Foods' });
    expect(foods!.b).not.toHaveProperty('brand');
    expect(foods!.c!.brand).toBe('42');
    expect(dishes!.d!.items[0]!.brand).toBe('Arla');
    expect(dishes!.d!.items[1]).not.toHaveProperty('brand');
    const [skyr, apple] = days!['2026-11-30']!.entries;
    expect(skyr!.brand).toBe('Arla');
    expect(apple).not.toHaveProperty('brand');
  });

  it('keeps the fruit & vegetable share between 0 and 100 g', () => {
    const parsed = parseBackup(
      JSON.stringify({
        v: 5,
        foods: {
          a: { name: 'Pfanne', o: 22 },
          b: { name: 'Zu viel', o: 250 },
          c: { name: 'Kaputt', o: 'x' },
        },
      }),
    );
    if (!parsed.ok) throw new Error('expected ok');
    expect(Object.values(parsed.content.foods!).map((food) => food.o)).toEqual([22, 100, 0]);
  });

  it('turns the fruit & vegetable switch of older backups into an amount', () => {
    const parsed = parseBackup(
      JSON.stringify({ v: 4, foods: { a: { name: 'Apfel', og: true }, b: { name: 'Brot', og: false } } }),
    );
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.content.foods!.a).toMatchObject({ o: 100 });
    expect(parsed.content.foods!.b).toMatchObject({ o: 0 });
    expect(parsed.content.foods!.a).not.toHaveProperty('og');
  });

  it('keeps only valid supplement marks', () => {
    const parsed = parseBackup(
      JSON.stringify({
        days: {
          '2026-11-30': { entries: [], supps: ['pm', 'noon', 'am'] },
          '2026-11-29': { entries: [], supps: [] },
        },
      }),
    );
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.content.days!['2026-11-30']!.supps).toEqual(['am', 'pm']);
    expect(parsed.content.days!['2026-11-29']).not.toHaveProperty('supps');
  });

  it('keeps only valid collapsed meals', () => {
    const parsed = parseBackup(JSON.stringify({ prefs: { collapsedMeals: ['s', 'x', 'b'] } }));
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.content.prefs!.collapsedMeals).toEqual(['b', 's']);
  });

  it('clamps goals and limits text length', () => {
    const parsed = parseBackup(
      JSON.stringify({
        goals: { k: -5, p: '150' },
        foods: { f: { name: 'x'.repeat(500), brand: 'y'.repeat(500) } },
      }),
    );
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.content.goals).toEqual({ ...DEFAULT_GOALS, k: 0, p: 150 });
    expect(parsed.content.foods!.f!.name).toHaveLength(MAX_NAME_LENGTH);
    expect(parsed.content.foods!.f!.brand).toHaveLength(MAX_BRAND_LENGTH);
  });
});

describe('applyBackup', () => {
  it('merges: same ids are replaced, other records are kept', () => {
    const store = new Store(null);
    store.load();
    store.put('steps', '2026-11-29', 5000);
    store.put('steps', '2026-11-30', 1);
    const parsed = parseBackup(createBackup(sampleData()).json);
    if (!parsed.ok) throw new Error('expected ok');
    applyBackup(store, parsed.content);
    expect(store.data.steps).toEqual({ '2026-11-29': 5000, '2026-11-30': 8421 });
    expect(store.data.goals.k).toBe(1900);
    expect(store.data.prefs.bp).toBe(false);
    expect(store.data.weights.k1!.kg).toBe(82.4);
  });
});
