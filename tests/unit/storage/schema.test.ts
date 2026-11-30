import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS } from '../../../src/domain/goals';
import {
  createEmptyData,
  DEFAULT_PREFS,
  normalizeData,
  normalizeMealList,
} from '../../../src/storage/schema';

describe('normalizeData', () => {
  it('returns empty data for anything that is not an object', () => {
    for (const raw of [null, undefined, 42, 'x', []]) expect(normalizeData(raw)).toEqual(createEmptyData());
  });

  it('fills missing parts with defaults', () => {
    const data = normalizeData({ steps: { '2026-11-30': 8000 }, goals: { k: 1800 }, prefs: { bp: false } });
    expect(data.steps).toEqual({ '2026-11-30': 8000 });
    expect(data.goals).toEqual({ ...DEFAULT_GOALS, k: 1800 });
    expect(data.prefs).toEqual({ ...DEFAULT_PREFS, bp: false });
    expect(data.foods).toEqual({});
  });

  it('ignores invalid goal values and collections', () => {
    const data = normalizeData({ goals: { k: 'abc', p: 120 }, foods: [1, 2], unknown: { a: 1 } });
    expect(data.goals.k).toBe(DEFAULT_GOALS.k);
    expect(data.goals.p).toBe(120);
    expect(data.foods).toEqual({});
    expect(data).not.toHaveProperty('unknown');
  });

  it('returns fresh objects every time', () => {
    const a = createEmptyData();
    a.goals.k = 1;
    a.foods.x = {} as never;
    expect(createEmptyData().goals.k).toBe(DEFAULT_GOALS.k);
    expect(createEmptyData().foods).toEqual({});
  });
});

describe('collapsed meals', () => {
  it('start with all meals expanded', () => {
    expect(createEmptyData().prefs.collapsedMeals).toEqual([]);
    expect(Object.isFrozen(DEFAULT_PREFS.collapsedMeals)).toBe(true);
  });

  it('keep valid meals once, in diary order', () => {
    expect(normalizeMealList(['s', 'b', 'x', 'b', 3])).toEqual(['b', 's']);
    expect(normalizeMealList('b')).toEqual([]);
    expect(normalizeData({ prefs: { collapsedMeals: ['d', 'l'] } }).prefs.collapsedMeals).toEqual(['l', 'd']);
  });
});
