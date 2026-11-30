import { describe, expect, it } from 'vitest';
import {
  bmi,
  bmiCategory,
  isPlausibleWeight,
  measurementBefore,
  sortedWeights,
  trailingAverage,
  type WeightEntry,
  weightStats,
} from '../../../src/domain/weight';

const entry = (date: string, kg: number, time = ''): WeightEntry => ({ date, time, kg, note: '' });

describe('weights', () => {
  const all = sortedWeights({
    a: entry('2026-11-01', 84),
    b: entry('2026-11-15', 83),
    c: entry('2026-11-29', 82.2),
    d: entry('2026-11-30', 82, '07:00'),
    broken: entry('2026-11-20', 0),
  });

  it('sorts and drops invalid entries', () => {
    expect(all.map((w) => w.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('checks plausibility', () => {
    expect(isPlausibleWeight(82)).toBe(true);
    expect(isPlausibleWeight(20)).toBe(false);
    expect(isPlausibleWeight(400)).toBe(false);
  });

  it('computes the 7-day trailing average', () => {
    expect(trailingAverage(all, all[3]!.t)).toBeCloseTo(82.1);
    expect(trailingAverage(all, all[0]!.t)).toBe(84);
  });

  it('computes statistics', () => {
    const stats = weightStats(all);
    expect(stats.count).toBe(4);
    expect(stats.change).toBeCloseTo(-2);
    expect(stats.perWeek).toBeCloseTo(-2 / ((all[3]!.t - all[0]!.t) / (7 * 86_400_000)));
    expect(stats.min).toBe(82);
    expect(stats.max).toBe(84);
    expect(weightStats([])).toEqual({ count: 0, change: null, perWeek: null, min: null, max: null });
    expect(weightStats(all.slice(2)).perWeek).toBeNull();
  });

  it('finds the measurement at least n days before', () => {
    expect(measurementBefore(all, all[3]!, 6)?.id).toBe('b');
    expect(measurementBefore(all, all[0]!, 6)).toBeNull();
  });
});

describe('BMI', () => {
  it('computes and categorises (WHO)', () => {
    expect(bmi(81, 180)).toBeCloseTo(25);
    expect(bmi(80, 0)).toBe(0);
    expect(bmiCategory(18.4)).toBe('under');
    expect(bmiCategory(24.9)).toBe('normal');
    expect(bmiCategory(25)).toBe('over');
    expect(bmiCategory(30)).toBe('obese');
  });
});
