/** German text formatting for nutrients, amounts, pace and imports. */
import { type DateKey, labelDayMonth } from '../core/dates';
import { formatFixed, formatNumber, formatPace, formatSmart } from '../core/format';
import { type DiaryEntry, isWholePortion, type Nutrients } from '../domain/nutrition';
import type { Pace } from '../domain/sport';

/** "P 12 · K 40 · F 8" (protein, carbs, fat in grams). */
export function macroLine(n: Pick<Nutrients, 'p' | 'c' | 'f'>): string {
  return `P ${formatSmart(n.p)} · K ${formatSmart(n.c)} · F ${formatSmart(n.f)}`;
}

export function portionsText(n: number): string {
  return `${formatNumber(n, 2)} ${n === 1 ? 'Portion' : 'Portionen'}`;
}

/** "1 Stück · 120 g", "250 ml" or "1,5 Portionen". */
export function entryAmountText(e: Pick<DiaryEntry, 't' | 'q' | 'u' | 'pl' | 'pg'>): string {
  if (e.t === 'd') return portionsText(e.q);
  let text = `${formatNumber(e.q)} ${e.u || 'g'}`;
  if (e.pl && e.pg && isWholePortion(e.q, e.pg)) text = `${formatNumber(e.q / e.pg, 2)} ${e.pl} · ${text}`;
  return text;
}

export function paceText(pace: Pace): string {
  if (pace.kind === 'speed') return `${formatFixed(pace.value, 1)} km/h`;
  if (pace.kind === 'swimPace') return `${formatPace(pace.value)} /100 m`;
  return `${formatPace(pace.value)} /km`;
}

export function paceLabel(pace: Pace): string {
  return pace.kind === 'speed' ? 'Tempo' : 'Pace';
}

/** Toast after importing steps, e.g. "7 Tage übernommen · heute 8.421". Rows are newest first. */
export function stepsImportSummary(rows: ReadonlyArray<readonly [DateKey, number]>, today: DateKey): string {
  const days = `${rows.length} ${rows.length === 1 ? 'Tag' : 'Tage'} übernommen`;
  const todayRow = rows.find(([day]) => day === today);
  if (todayRow) return `${days} · heute ${formatNumber(todayRow[1])}`;
  const latest = rows[0];
  return latest
    ? `${days} · ${labelDayMonth(latest[0])} ${formatNumber(latest[1])}`
    : 'Keine Schritte gefunden';
}
