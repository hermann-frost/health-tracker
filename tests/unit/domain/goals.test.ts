import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS, goalValue, macroSummary } from '../../../src/domain/goals';

describe('goals', () => {
  it('falls back to defaults for missing or invalid values', () => {
    expect(goalValue({}, 'k')).toBe(DEFAULT_GOALS.k);
    expect(goalValue({ k: 0 }, 'k')).toBe(DEFAULT_GOALS.k);
    expect(goalValue({ k: Number.NaN }, 'k')).toBe(DEFAULT_GOALS.k);
    expect(goalValue({ k: 1800 }, 'k')).toBe(1800);
  });

  it('allows 0 for optional goals', () => {
    expect(goalValue({ height: 0 }, 'height')).toBe(0);
    expect(goalValue({ wGoal: 0 }, 'wGoal')).toBe(0);
  });

  it('summarises macro goals', () => {
    expect(macroSummary({ k: 2200, p: 140, c: 240, f: 70 })).toEqual({
      kcal: 2150,
      proteinPct: 26,
      carbsPct: 45,
      fatPct: 29,
      difference: -50,
    });
    expect(macroSummary({ k: 2000, p: 0, c: 0, f: 0 })).toBeNull();
  });
});
