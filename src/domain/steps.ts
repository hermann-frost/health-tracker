/** Steps: import from Apple Health text and statistics. */
import type { DateKey } from '../core/dates';
import { pad2 } from '../core/format';
import { average, sum } from '../core/math';
import type { Bucket } from './ranges';

/** Steps per day. */
export type StepsLog = Record<DateKey, number>;

export const MAX_STEPS_PER_DAY = 200_000;

function parseStepCount(token: string): number {
  const t = token.replace(/[.,]$/, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
  return Math.round(parseFloat(t.replace(',', '.')));
}

/**
 * Reads "date + number" pairs from text produced by an iOS Shortcut.
 * Accepts lines or ";"-separated items like "2026-11-28 8432", "2026-11-28_8.432",
 * "28.11.2026, 00:00 8432" or "28.11.26 8432". Future dates are ignored.
 * Returns one value per day, newest first.
 */
export function parseStepsText(text: string, today: DateKey): Array<[DateKey, number]> {
  const byDay = new Map<DateKey, number>();
  for (const rawLine of String(text ?? '').split(/[\n;]+/)) {
    const line = rawLine.replace(/_/g, ' ').trim();
    if (!line) continue;
    let day: DateKey | null = null;
    let match: RegExpMatchArray | null = line.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) day = `${match[1]}-${pad2(Number(match[2]))}-${pad2(Number(match[3]))}`;
    else {
      match = line.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
      if (match) {
        const year = match[3]!.length === 2 ? `20${match[3]}` : match[3]!;
        day = `${year}-${pad2(Number(match[2]))}-${pad2(Number(match[1]))}`;
      }
    }
    if (!day || !match) continue;
    const rest = line
      .replace(match[0], ' ')
      .replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ')
      // thousands separated by (narrow, no-break) spaces: "8 432"
      .replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, '$1');
    const tokens = rest.match(/\d[\d.,]*/g);
    if (!tokens) continue;
    const value = parseStepCount(tokens[tokens.length - 1]!);
    if (Number.isFinite(value) && value >= 0 && value < MAX_STEPS_PER_DAY && day <= today)
      byDay.set(day, value);
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

/** Extracts the steps payload from a URL fragment like "#steps=2026-11-28_8432;…". */
export function stepsPayloadFromHash(hash: string): string | null {
  const match = String(hash ?? '').match(/^#steps=(.*)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!.replace(/\+/g, ' '));
  } catch {
    return match[1]!;
  }
}

export interface StepsStats {
  /** Days in the range that have a value */
  loggedDays: DateKey[];
  total: number;
  /** Average over logged days */
  average: number;
  bestDay: DateKey | null;
  bestValue: number;
  /** Logged days that reached the goal */
  goalDays: number;
}

export function stepsStats(steps: StepsLog, days: readonly DateKey[], goal: number): StepsStats {
  const loggedDays = days.filter((d) => steps[d] != null);
  const values = loggedDays.map((d) => Number(steps[d]) || 0);
  let bestDay: DateKey | null = null;
  let bestValue = 0;
  loggedDays.forEach((d, i) => {
    if (bestDay === null || values[i]! > bestValue) {
      bestDay = d;
      bestValue = values[i]!;
    }
  });
  return {
    loggedDays,
    total: sum(values),
    average: average(values),
    bestDay,
    bestValue,
    goalDays: values.filter((v) => v >= goal).length,
  };
}

/** Average steps per logged day in a chart bucket (0 if nothing logged). */
export function bucketAverage(steps: StepsLog, bucket: Pick<Bucket, 'days'>): number {
  return average(bucket.days.filter((d) => steps[d] != null).map((d) => Number(steps[d]) || 0));
}
