/** Number and duration formatting in German locale (decimal comma, dot as thousands separator). */

const LOCALE = 'de-DE';

export const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Parses user input into a number. Accepts German ("1,5", "2.200") and English ("1.5") notation;
 * numbers are returned unchanged. Returns 0 for anything that is not a finite number.
 */
export function parseNumber(input: unknown): number {
  if (typeof input === 'number') return Number.isFinite(input) ? input : 0;
  let s = String(input ?? '')
    .trim()
    .replace(/\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  // "2.200" is a German thousands separator, "0.114" is a decimal point
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/** Formats with up to `maxDecimals` decimals, e.g. 2200 → "2.200", 1.25 → "1,3" (maxDecimals 1). */
export function formatNumber(n: number, maxDecimals = 0): string {
  return (Number(n) || 0).toLocaleString(LOCALE, { maximumFractionDigits: maxDecimals });
}

/** Formats with exactly `decimals` decimals, e.g. 77 → "77,0". */
export function formatFixed(n: number, decimals = 1): string {
  return (Number(n) || 0).toLocaleString(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Value for an input field: no thousands separator, comma as decimal separator, max. 2 decimals. */
export function toInputValue(n: unknown): string {
  const v = Number(n);
  return Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : '';
}

/** One decimal below 10, none above (used for grams in compact lines). */
export function formatSmart(n: number): string {
  return formatNumber(n, Math.abs(n) < 10 ? 1 : 0);
}

/** Millilitres as litres without unit, e.g. 1500 → "1,5". */
export function formatLiters(ml: number): string {
  return formatNumber(ml / 1000, 2);
}

/** Signed difference, e.g. -1.25 → "−1,3", 0 → "±0,0". */
export function formatSigned(n: number, decimals = 1): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '±';
  return sign + formatFixed(Math.abs(n), decimals);
}

/** Minutes as m:ss, e.g. 5.5 → "5:30". */
export function formatPace(minutes: number): string {
  const total = Math.round(minutes * 60);
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
}

/** Minutes as "45 min" or "1 h 05 min". */
export function formatDuration(minutes: number): string {
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)} h ${pad2(m % 60)} min` : `${m} min`;
}
