/**
 * Supplements ("Supps"): for each day, whether they were taken in the morning and in the evening.
 * Stored in the day log as the list of times taken; a day without the list means none taken.
 */
import type { DateKey } from '../core/dates';
import type { DayLog } from './nutrition';

export type SuppTime = 'am' | 'pm';
export const SUPP_TIMES: readonly SuppTime[] = ['am', 'pm'];

/** Valid, distinct times in the order morning, evening. */
export function normalizeSupps(value: unknown): SuppTime[] {
  return Array.isArray(value) ? SUPP_TIMES.filter((time) => value.includes(time)) : [];
}

export function isSuppTaken(day: Pick<DayLog, 'supps'> | undefined, time: SuppTime): boolean {
  return day?.supps?.includes(time) ?? false;
}

/** The day log with the mark for `time` switched; everything else of the day stays as it is. */
export function toggleSupp(day: DayLog | undefined, date: DateKey, time: SuppTime): DayLog {
  const { supps = [], ...rest } = day ?? { date, entries: [] };
  const next = supps.includes(time) ? supps.filter((t) => t !== time) : normalizeSupps([...supps, time]);
  return next.length ? { ...rest, date, supps: next } : { ...rest, date };
}
