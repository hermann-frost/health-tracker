/** Body weight: trend, BMI and statistics. */
import { type DateKey, timestampOf } from '../core/dates';
import { parseNumber } from '../core/format';
import { average } from '../core/math';

export interface WeightEntry {
  date: DateKey;
  time: string;
  kg: number;
  note: string;
}

export interface TimedWeight extends WeightEntry {
  id: string;
  t: number;
}

const DAY_MS = 86_400_000;

export function sortedWeights(entries: Readonly<Record<string, WeightEntry>>): TimedWeight[] {
  return Object.entries(entries)
    .map(([id, w]) => ({ ...w, id, kg: parseNumber(w.kg), t: timestampOf(w.date, w.time) }))
    .filter((w) => w.kg > 0)
    .sort((a, b) => a.t - b.t);
}

export function isPlausibleWeight(kg: number): boolean {
  return kg > 20 && kg < 400;
}

/** Average of all measurements in the `windowDays` before (and including) time `t`. */
export function trailingAverage(all: readonly TimedWeight[], t: number, windowDays = 7): number {
  return average(all.filter((w) => w.t <= t && w.t > t - windowDays * DAY_MS).map((w) => w.kg));
}

export function bmi(kg: number, heightCm: number): number {
  const m = heightCm / 100;
  return m > 0 && kg > 0 ? kg / (m * m) : 0;
}

export type BmiCategory = 'under' | 'normal' | 'over' | 'obese';

/** WHO categories for adults. */
export function bmiCategory(value: number): BmiCategory {
  if (value < 18.5) return 'under';
  if (value < 25) return 'normal';
  if (value < 30) return 'over';
  return 'obese';
}

export interface WeightStats {
  count: number;
  /** Last minus first measurement in the list, null if fewer than 2 */
  change: number | null;
  /** Change per week, null if the list spans less than a week */
  perWeek: number | null;
  min: number | null;
  max: number | null;
}

export function weightStats(list: readonly TimedWeight[]): WeightStats {
  const first = list[0];
  const last = list[list.length - 1];
  const change = first && last && list.length > 1 ? last.kg - first.kg : null;
  const weeks = first && last ? (last.t - first.t) / (7 * DAY_MS) : 0;
  return {
    count: list.length,
    change,
    perWeek: change !== null && weeks >= 1 ? change / weeks : null,
    min: list.length ? Math.min(...list.map((w) => w.kg)) : null,
    max: list.length ? Math.max(...list.map((w) => w.kg)) : null,
  };
}

/** Latest measurement that is at least `days` older than `reference` (for "vs. last week"). */
export function measurementBefore(
  list: readonly TimedWeight[],
  reference: TimedWeight,
  days: number,
): TimedWeight | null {
  const earlier = list.filter((w) => w.t <= reference.t - days * DAY_MS);
  return earlier[earlier.length - 1] ?? null;
}
