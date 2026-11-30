/** Date ranges for charts and statistics, and grouping of days into chart buckets. */
import {
  addDays,
  daysBetween,
  type DateKey,
  fromDateKey,
  labelDayMonth,
  labelShort,
  toDateKey,
  weekStart,
} from '../core/dates';

export type RangeKey = '7' | '30' | '90' | '365' | 'all' | 'custom';
export const RANGE_KEYS: readonly RangeKey[] = ['7', '30', '90', '365', 'all', 'custom'];

export interface RangeState {
  key: RangeKey;
  from?: DateKey;
  to?: DateKey;
}

export interface ResolvedRange {
  from: DateKey;
  to: DateKey;
  /** Number of days, inclusive */
  days: number;
}

/**
 * Turns a range selection into concrete dates.
 * "all" starts at the earliest day with data (or 30 days back if there is none).
 */
export function resolveRange(
  state: RangeState,
  today: DateKey,
  dataDays: readonly string[] = [],
): ResolvedRange {
  let from: DateKey;
  let to: DateKey = today;
  if (state.key === 'custom') {
    from = state.from ?? addDays(today, -29);
    to = state.to ?? today;
    if (from > to) [from, to] = [to, from];
  } else if (state.key === 'all') {
    const first = [...dataDays].filter(Boolean).sort()[0];
    from = first && first < today ? first : addDays(today, -29);
  } else {
    from = addDays(today, -(Number(state.key) - 1));
  }
  return { from, to, days: daysBetween(from, to) + 1 };
}

export type BucketUnit = 'day' | 'week' | 'month';

export interface Bucket {
  /** First day of the bucket */
  key: DateKey;
  /** Days of the bucket that lie inside the range */
  days: DateKey[];
  /** Short axis label */
  label: string;
  /** Label for the chart read-out */
  longLabel: string;
}

/** Groups a range into days (≤ 92 days), weeks (≤ 2 years) or months. */
export function bucketize(from: DateKey, to: DateKey): { unit: BucketUnit; buckets: Bucket[] } {
  const total = daysBetween(from, to) + 1;
  const buckets: Bucket[] = [];
  if (total <= 92) {
    for (let k = from; k <= to; k = addDays(k, 1)) {
      buckets.push({ key: k, days: [k], label: labelDayMonth(k), longLabel: labelShort(k) });
    }
    return { unit: 'day', buckets };
  }
  if (total <= 730) {
    for (let k = weekStart(from); k <= to; k = addDays(k, 7)) {
      const days: DateKey[] = [];
      for (let i = 0; i < 7; i++) {
        const d = addDays(k, i);
        if (d >= from && d <= to) days.push(d);
      }
      buckets.push({ key: k, days, label: labelDayMonth(k), longLabel: `Woche ab ${labelShort(k)}` });
    }
    return { unit: 'week', buckets };
  }
  const cursor = fromDateKey(from);
  cursor.setDate(1);
  while (toDateKey(cursor) <= to) {
    const month = cursor.getMonth();
    const days: DateKey[] = [];
    for (const d = new Date(cursor); d.getMonth() === month; d.setDate(d.getDate() + 1)) {
      const k = toDateKey(d);
      if (k >= from && k <= to) days.push(k);
    }
    buckets.push({
      key: toDateKey(cursor),
      days,
      label: cursor.toLocaleDateString('de-DE', { month: 'short' }),
      longLabel: cursor.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }),
    });
    cursor.setMonth(month + 1);
  }
  return { unit: 'month', buckets };
}
