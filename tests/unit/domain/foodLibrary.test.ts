import { describe, expect, it } from 'vitest';
import {
  checkFoodValues,
  compareByName,
  EMPTY_FOOD_INPUT,
  findDuplicate,
  foodFromInput,
  type FoodInput,
  foodLabel,
  inputFromFood,
  isSameFood,
  knownBrands,
  matchesSearch,
  sortedByName,
} from '../../../src/domain/foodLibrary';
import { type Food, type FoodNutrientKey, MAX_NAME_LENGTH } from '../../../src/domain/nutrition';

const NOW = 1_764_500_000_000;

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
  og: false,
  pl: '',
  pg: 0,
  ts: 0,
  ...values,
});

const input = (values: Partial<FoodInput>): FoodInput => ({ ...EMPTY_FOOD_INPUT, ...values });

function parsed(values: Partial<FoodInput>): Food {
  const result = foodFromInput(input(values), NOW);
  if (!result.ok) throw new Error(`expected a food, got ${result.error}`);
  return result.food;
}

describe('foodFromInput', () => {
  it('stores name, brand and all nutrient values', () => {
    const skyr = parsed({
      name: '  Skyr   natur ',
      brand: ' Arla ',
      k: '63',
      f: '0,2',
      sf: '0,1',
      c: '4',
      s: '4',
      p: '11',
    });
    expect(skyr).toEqual(
      food({ name: 'Skyr natur', brand: 'Arla', k: 63, f: 0.2, sf: 0.1, c: 4, s: 4, p: 11, ts: NOW }),
    );
  });

  it('counts empty values as 0', () => {
    expect(parsed({ name: 'Apfel', k: '54', f: '0,4' })).toMatchObject({ sf: 0, s: 0, b: 0, p: 0 });
  });

  it('leaves out the brand when it is empty', () => {
    expect(parsed({ name: 'Apfel', brand: '   ' })).not.toHaveProperty('brand');
  });

  it('requires a name, also when a brand is given', () => {
    expect(foodFromInput(input({ name: '  ', brand: 'Arla' }), NOW)).toEqual({
      ok: false,
      error: 'nameMissing',
    });
  });

  it('limits the name length', () => {
    expect(parsed({ name: 'x'.repeat(500) }).name).toHaveLength(MAX_NAME_LENGTH);
  });

  it('computes energy from the macronutrients if it is left empty', () => {
    expect(parsed({ name: 'Linsen', p: '24', c: '40', f: '1,5', b: '11' }).k).toBe(292); // 291.5 rounded
    expect(parsed({ name: 'Wasser' }).k).toBe(0);
  });

  it('keeps a portion only with name and size', () => {
    expect(parsed({ name: 'Ei', pl: 'Stück', pg: '60' })).toMatchObject({ pl: 'Stück', pg: 60 });
    expect(parsed({ name: 'Ei', pl: 'Stück', pg: '' })).toMatchObject({ pl: '', pg: 0 });
    expect(parsed({ name: 'Ei', pl: ' ', pg: '60' })).toMatchObject({ pl: '', pg: 0 });
  });

  it('ignores negative values and keeps unit and fruit & vegetable flag', () => {
    expect(parsed({ name: 'Saft', u: 'ml', og: true, k: '-5', s: '-1', sf: '-2' })).toMatchObject({
      u: 'ml',
      og: true,
      k: 0,
      s: 0,
      sf: 0,
    });
  });

  it('round-trips with inputFromFood', () => {
    const original = food({
      name: 'Skyr natur',
      brand: 'Arla',
      k: 63,
      f: 0.2,
      sf: 0.1,
      p: 11,
      pl: 'Becher',
      pg: 450,
      ts: NOW,
    });
    expect(inputFromFood(original)).toMatchObject({
      name: 'Skyr natur',
      brand: 'Arla',
      f: '0,2',
      sf: '0,1',
      pg: '450',
    });
    expect(parsed(inputFromFood(original))).toEqual(original);
    expect(inputFromFood(food({ name: 'Apfel' })).brand).toBe('');
  });

  it('starts with an empty form', () => {
    expect(Object.values(EMPTY_FOOD_INPUT).filter((value) => value !== '')).toEqual(['g', false]);
  });
});

describe('foodLabel', () => {
  it('adds the brand in parentheses', () => {
    expect(foodLabel({ name: 'Skyr natur', brand: 'Arla' })).toBe('Skyr natur (Arla)');
    expect(foodLabel({ name: 'Apfel' })).toBe('Apfel');
    expect(foodLabel({ name: 'Apfel', brand: ' ' })).toBe('Apfel');
  });
});

describe('matchesSearch', () => {
  const skyr = { name: 'Skyr natur', brand: 'Arla' };

  it.each(['', 'skyr', 'SKYR', 'arla', 'natur arla', 'sky ar'])(
    'finds "Skyr natur (Arla)" with %j',
    (query) => {
      expect(matchesSearch(skyr, query)).toBe(true);
    },
  );

  it.each(['ehrmann', 'skyr ehrmann', 'joghurt'])('does not find it with %j', (query) => {
    expect(matchesSearch(skyr, query)).toBe(false);
  });

  it('ignores accents and "ß"', () => {
    expect(matchesSearch({ name: 'Müsli', brand: 'Seitenbacher' }, 'musli')).toBe(true);
    expect(matchesSearch({ name: 'Grieß' }, 'griess')).toBe(true);
    expect(matchesSearch({ name: 'Joghurt', brand: 'Müller' }, 'MULLER')).toBe(true);
  });

  it('works for dishes, which have no brand', () => {
    expect(matchesSearch({ name: 'Overnight Oats' }, 'oats')).toBe(true);
  });
});

describe('sorting', () => {
  it('sorts by name, then brand, unbranded first, ignoring case', () => {
    const foods = {
      a: food({ name: 'Skyr natur', brand: 'Ehrmann' }),
      b: food({ name: 'apfel' }),
      c: food({ name: 'Skyr natur', brand: 'arla' }),
      d: food({ name: 'Skyr natur' }),
      e: food({ name: 'Banane' }),
    };
    expect(sortedByName(foods).map(([id]) => id)).toEqual(['b', 'e', 'd', 'c', 'a']);
    expect(compareByName({ name: 'Skyr', brand: 'Arla' }, { name: 'skyr', brand: 'ARLA' })).toBe(0);
  });
});

describe('duplicates', () => {
  const foods = {
    arla: food({ name: 'Skyr natur', brand: 'Arla' }),
    apple: food({ name: 'Apfel' }),
  };

  it('treats name and brand together as the identity', () => {
    expect(isSameFood({ name: 'skyr  natur', brand: 'ARLA' }, foods.arla)).toBe(true);
    expect(isSameFood({ name: 'Skyr natur', brand: 'Ehrmann' }, foods.arla)).toBe(false);
    expect(isSameFood({ name: 'Skyr natur' }, foods.arla)).toBe(false);
    expect(isSameFood({ name: 'Apfel', brand: '' }, foods.apple)).toBe(true);
  });

  it('finds another food with the same identity', () => {
    expect(findDuplicate(foods, { name: 'Skyr Natur', brand: 'arla' })).toBe('arla');
    expect(findDuplicate(foods, { name: 'Skyr natur', brand: 'Ehrmann' })).toBeNull();
    expect(findDuplicate(foods, { name: 'Skyr natur' })).toBeNull();
  });

  it('ignores the food being edited', () => {
    expect(findDuplicate(foods, { name: 'Skyr natur', brand: 'Arla' }, 'arla')).toBeNull();
    expect(findDuplicate(foods, { name: 'Apfel' }, 'arla')).toBe('apple');
  });
});

describe('knownBrands', () => {
  it('lists each brand once, alphabetically, in its first spelling', () => {
    const foods = {
      a: food({ name: 'Skyr', brand: 'Arla' }),
      b: food({ name: 'Butter', brand: 'ARLA ' }),
      c: food({ name: 'Haferflocken', brand: 'Kölln' }),
      d: food({ name: 'Apfel' }),
      e: food({ name: 'Joghurt', brand: 'ehrmann' }),
    };
    expect(knownBrands(foods)).toEqual(['Arla', 'ehrmann', 'Kölln']);
    expect(knownBrands({})).toEqual([]);
  });
});

describe('checkFoodValues', () => {
  const values = (v: Partial<Record<FoodNutrientKey, string>>) => ({
    k: '',
    f: '',
    sf: '',
    c: '',
    s: '',
    b: '',
    p: '',
    ...v,
  });

  it('accepts consistent values', () => {
    expect(
      checkFoodValues(values({ k: '54', f: '0,4', sf: '0,1', c: '11,4', s: '10,3', b: '2', p: '0,3' })),
    ).toEqual({ kind: 'ok' });
  });

  it('rejects more saturated fat than fat', () => {
    expect(checkFoodValues(values({ k: '100', f: '5', sf: '6' })).kind).toBe('saturatedExceedsFat');
    expect(checkFoodValues(values({ k: '100', f: '5', sf: '5' })).kind).not.toBe('saturatedExceedsFat');
  });

  it('rejects more sugar than carbohydrates', () => {
    expect(checkFoodValues(values({ k: '100', c: '10', s: '12' })).kind).toBe('sugarExceedsCarbs');
  });

  it('does not complain about parts while the whole is still empty', () => {
    expect(checkFoodValues(values({ k: '100', sf: '3', s: '4' })).kind).toBe('ok');
  });

  it('suggests kcal from macros when energy is empty', () => {
    expect(checkFoodValues(values({ f: '1', c: '10', p: '5' }))).toEqual({
      kind: 'kcalFromMacros',
      kcal: 69,
    });
  });

  it('warns when energy deviates more than 15 %', () => {
    expect(checkFoodValues(values({ k: '300', f: '1', c: '10', p: '5' }))).toEqual({
      kind: 'kcalMismatch',
      kcal: 69,
    });
  });
});
