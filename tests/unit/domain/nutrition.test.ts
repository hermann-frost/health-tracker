import { describe, expect, it } from 'vitest';
import {
  addNutrients,
  type DayLog,
  dayTotal,
  type Dish,
  dishPerPortion,
  dishTotal,
  energyFromNutrients,
  entryNutrients,
  currentSnapshot,
  type Food,
  identityOf,
  ingredientOf,
  isFruitVeg,
  isSnapshotOutdated,
  isLogged,
  MAX_BRAND_LENGTH,
  normalizeBrand,
  isWholePortion,
  mealForHour,
  NUTRIENT_KEYS,
  type Nutrients,
  perGram,
  portionCount,
  scaleNutrients,
  unitOf,
  waterOf,
  withWater,
  ZERO_NUTRIENTS,
} from '../../../src/domain/nutrition';

const food = (values: Partial<Food>): Food => ({
  name: 'Test',
  u: 'g',
  k: 0,
  f: 0,
  sf: 0,
  c: 0,
  s: 0,
  b: 0,
  p: 0,
  o: 0,
  pl: '',
  pg: 0,
  ts: 0,
  ...values,
});

const n = (values: Partial<Nutrients>): Nutrients => ({ ...ZERO_NUTRIENTS, ...values });

describe('nutrients', () => {
  it('lists every nutrient once, in the order of a nutrition table', () => {
    expect(NUTRIENT_KEYS).toEqual(['k', 'f', 'sf', 'c', 's', 'b', 'p', 'o']);
    expect(Object.keys(ZERO_NUTRIENTS).sort()).toEqual([...NUTRIENT_KEYS].sort());
  });

  it('foods count fully, partly or not at all as fruit & vegetables', () => {
    expect(isFruitVeg(food({ o: 100 }))).toBe(true);
    expect(isFruitVeg(food({ o: 22 }))).toBe(true);
    expect(isFruitVeg(food({ o: 0 }))).toBe(false);
  });
});

describe('nutrient arithmetic', () => {
  it('adds and scales all nutrients, including saturated fat', () => {
    expect(addNutrients(n({ k: 100, p: 5, sf: 1 }), n({ k: 50, f: 2, sf: 0.5 }), 2)).toEqual(
      n({ k: 200, p: 5, f: 4, sf: 2 }),
    );
    expect(scaleNutrients(n({ k: 2, c: 0.5, sf: 0.01 }), 150)).toEqual(n({ k: 300, c: 75, sf: 1.5 }));
    expect(scaleNutrients(undefined, 3)).toEqual(ZERO_NUTRIENTS);
  });

  it('computes values per gram, including the fruit & vegetable share', () => {
    const egg = food({ k: 137, f: 9.3, sf: 2.8, c: 0.7, s: 0.7, p: 12.9 });
    const expected = { k: 1.37, f: 0.093, sf: 0.028, c: 0.007, s: 0.007, b: 0, p: 0.129, o: 0 };
    const perG = perGram(egg);
    for (const key of NUTRIENT_KEYS) expect(perG[key], key).toBeCloseTo(expected[key], 10);
    expect(perGram(food({ k: 54, o: 100 })).o).toBe(1);
    expect(perGram(food({ k: 120, o: 22 })).o).toBeCloseTo(0.22);
  });

  it('computes energy from macronutrients with EU factors', () => {
    expect(energyFromNutrients({ p: 10, c: 10, f: 10, b: 5 })).toBe(40 + 40 + 90 + 10);
    expect(energyFromNutrients({ p: 10, c: 10, f: 10 })).toBe(170);
  });

  it('detects the unit', () => {
    expect(unitOf({ u: 'ml' })).toBe('ml');
    expect(unitOf({ u: 'kg' })).toBe('g');
    expect(unitOf({})).toBe('g');
  });
});

describe('food identity (name and brand)', () => {
  it('normalises brands: trimmed, single spaces, limited length, none if empty', () => {
    expect(normalizeBrand('  Arla   Foods ')).toBe('Arla Foods');
    expect(normalizeBrand('')).toBeUndefined();
    expect(normalizeBrand('   ')).toBeUndefined();
    expect(normalizeBrand(undefined)).toBeUndefined();
    expect(normalizeBrand('x'.repeat(200))).toHaveLength(MAX_BRAND_LENGTH);
  });

  it('takes a snapshot of name and brand, leaving out an empty brand', () => {
    expect(identityOf(food({ name: 'Skyr natur', brand: ' Arla ' }))).toEqual({
      name: 'Skyr natur',
      brand: 'Arla',
    });
    expect(identityOf(food({ name: 'Apfel', brand: '' }))).toEqual({ name: 'Apfel' });
    expect(identityOf(food({ name: 'Apfel' }))).not.toHaveProperty('brand');
  });

  it('builds dish ingredients with identity, unit and values per gram', () => {
    const oats = food({ name: 'Haferflocken', brand: 'Kölln', k: 372, p: 13.5 });
    const item = ingredientOf('f1', oats, 80);
    expect(item).toMatchObject({ id: 'f1', name: 'Haferflocken', brand: 'Kölln', g: 80, u: 'g' });
    expect(item.per.k).toBeCloseTo(3.72);
    expect(ingredientOf('f2', food({ name: 'Milch', u: 'ml' }), 200)).not.toHaveProperty('brand');
  });
});

describe('dishes', () => {
  const foods = { rice: food({ k: 350, c: 78, p: 7 }), chicken: food({ k: 110, p: 23, f: 1.5 }) };
  const dish: Dish = {
    name: 'Bowl',
    n: 2,
    ts: 0,
    items: [
      { id: 'rice', name: 'Reis', g: 200, u: 'g', per: n({}) },
      { id: 'chicken', name: 'Huhn', g: 300, u: 'g', per: n({}) },
      { id: 'deleted', name: 'Soße', g: 50, u: 'g', per: n({ k: 2, f: 0.1 }) },
    ],
  };

  it('uses current food values and the snapshot for deleted foods', () => {
    const total = dishTotal(dish, foods);
    expect(total.k).toBeCloseTo(700 + 330 + 100);
    expect(total.p).toBeCloseTo(14 + 69);
    expect(total.f).toBeCloseTo(4.5 + 5);
  });

  it('divides by the number of portions (at least 1)', () => {
    expect(dishPerPortion(dish, foods).k).toBeCloseTo(565);
    expect(portionCount({ n: 0 })).toBe(1);
    expect(portionCount({ n: 3 })).toBe(3);
  });
});

describe('diary', () => {
  const day: DayLog = {
    date: '2026-11-30',
    w: 750,
    entries: [
      { id: 'e1', t: 'f', ref: 'a', name: 'Apfel', q: 150, u: 'g', per: n({ k: 0.54, o: 1 }), m: 'b' },
      { id: 'e2', t: 'd', ref: 'd', name: 'Bowl', q: 1.5, u: 'P', per: n({ k: 400, p: 30 }), m: 'l' },
    ],
  };

  it('sums the day', () => {
    const total = dayTotal(day);
    expect(total.k).toBeCloseTo(81 + 600);
    expect(total.p).toBeCloseTo(45);
    expect(total.o).toBeCloseTo(150);
    expect(entryNutrients(day.entries[1]!).k).toBe(600);
  });

  it('sets the water of a day, keeping everything else', () => {
    expect(withWater(undefined, '2026-11-30', 249.6)).toEqual({ date: '2026-11-30', entries: [], w: 250 });
    const withSupps = { ...day, supps: ['am' as const] };
    expect(withWater(withSupps, day.date, 1000)).toEqual({ ...withSupps, w: 1000 });
    expect(withWater(day, day.date, -300).w).toBe(0);
  });

  it('handles missing days', () => {
    expect(dayTotal(undefined)).toEqual(ZERO_NUTRIENTS);
    expect(isLogged(undefined)).toBe(false);
    expect(isLogged(day)).toBe(true);
    expect(waterOf(day)).toBe(750);
    expect(waterOf(undefined)).toBe(0);
  });

  it('suggests the meal for the hour', () => {
    expect(mealForHour(7)).toBe('b');
    expect(mealForHour(12)).toBe('l');
    expect(mealForHour(15)).toBe('s');
    expect(mealForHour(19)).toBe('d');
    expect(mealForHour(23)).toBe('s');
  });

  it('recognises whole portions in quarter steps', () => {
    expect(isWholePortion(150, 150)).toBe(true);
    expect(isWholePortion(75, 150)).toBe(true);
    expect(isWholePortion(100, 150)).toBe(false);
    expect(isWholePortion(100, 0)).toBe(false);
  });
});

describe('entry snapshots', () => {
  const butter = food({ name: 'Butter', brand: 'Kerrygold', k: 741, f: 83, sf: 52, pl: 'Portion', pg: 20 });
  const bread = food({ name: 'Vollkornbrot', k: 205, f: 1.5, sf: 0.3, c: 36 });
  const foods = { butter, bread };
  const dishes: Record<string, Dish> = {
    toast: {
      name: 'Butterbrot',
      n: 2,
      ts: 0,
      items: [ingredientOf('bread', bread, 100), ingredientOf('butter', butter, 20)],
    },
  };

  it('describes what a food entry would store if logged now', () => {
    const current = currentSnapshot({ t: 'f', ref: 'butter' }, foods, dishes)!;
    expect(current).toMatchObject({ name: 'Butter', brand: 'Kerrygold', u: 'g', pl: 'Portion', pg: 20 });
    expect(current.per.sf).toBeCloseTo(0.52);
    expect(currentSnapshot({ t: 'f', ref: 'bread' }, foods, dishes)).not.toHaveProperty('pl');
  });

  it('describes a dish entry per portion', () => {
    const current = currentSnapshot({ t: 'd', ref: 'toast' }, foods, dishes)!;
    expect(current).toMatchObject({ name: 'Butterbrot', u: 'P' });
    expect(current.per.sf).toBeCloseTo((0.3 + 10.4) / 2);
  });

  it('is null when the food or dish was deleted', () => {
    expect(currentSnapshot({ t: 'f', ref: 'gone' }, foods, dishes)).toBeNull();
    expect(currentSnapshot({ t: 'd', ref: 'gone' }, foods, dishes)).toBeNull();
  });

  it('detects entries whose food has changed since logging', () => {
    const current = currentSnapshot({ t: 'f', ref: 'butter' }, foods, dishes)!;
    expect(isSnapshotOutdated(current, current)).toBe(false);
    expect(isSnapshotOutdated(structuredClone(current), current)).toBe(false);
    expect(isSnapshotOutdated({ ...current, per: { ...current.per, sf: 0 } }, current)).toBe(true);
    expect(isSnapshotOutdated({ ...current, name: 'Butter alt' }, current)).toBe(true);
    expect(isSnapshotOutdated({ ...current, brand: undefined }, current)).toBe(true);
    expect(isSnapshotOutdated({ ...current, pg: 10 }, current)).toBe(true);
    expect(isSnapshotOutdated({ ...current, u: 'ml' }, current)).toBe(true);
  });

  it('ignores rounding noise', () => {
    const current = currentSnapshot({ t: 'f', ref: 'bread' }, foods, dishes)!;
    const noisy = { ...current, per: { ...current.per, k: current.per.k + 1e-13 } };
    expect(isSnapshotOutdated(noisy, current)).toBe(false);
  });
});
