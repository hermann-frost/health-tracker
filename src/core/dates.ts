/**
 * Calendar helpers. Days are identified by local-time keys "YYYY-MM-DD",
 * which sort correctly as strings.
 */
import { pad2 } from './format';

export type DateKey = string;

const LOCALE = 'de-DE';
const DAY_MS = 86_400_000;

export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fromDateKey(key: DateKey): Date {
  const [y = 1970, m = 1, d = 1] = String(key).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}

export function isDateKey(value: unknown): value is DateKey {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isTimeOfDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value);
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Whole days from `a` to `b` (DST-safe). */
export function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((fromDateKey(b).getTime() - fromDateKey(a).getTime()) / DAY_MS);
}

/** All day keys from `from` to `to`, inclusive. */
export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Monday of the week containing `key`. */
export function weekStart(key: DateKey): DateKey {
  return addDays(key, -((fromDateKey(key).getDay() + 6) % 7));
}

/** Timestamp of a day and optional "HH:MM" time (noon if no time is given). */
export function timestampOf(key: DateKey, time?: string): number {
  const d = fromDateKey(key);
  if (time && isTimeOfDay(time)) {
    const [h = 0, m = 0] = time.split(':').map(Number);
    d.setHours(h, m);
  } else d.setHours(12);
  return d.getTime();
}

export function currentTime(now: Date = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

/** "28.11." */
export function labelDayMonth(key: DateKey): string {
  const d = fromDateKey(key);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

/** "Sa., 28.11." */
export function labelShort(key: DateKey): string {
  return fromDateKey(key).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/** "Sa., 28.11.2026" */
export function labelFull(key: DateKey): string {
  return fromDateKey(key).toLocaleDateString(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

/** "heute", "gestern" or the short label. */
export function labelRelative(key: DateKey, today: DateKey): string {
  if (key === today) return 'heute';
  if (key === addDays(today, -1)) return 'gestern';
  return labelShort(key);
}

export const WEEKDAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
