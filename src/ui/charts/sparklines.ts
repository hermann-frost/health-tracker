/** Small trend graphics for the overview tiles (scaled with viewBox, no text). */
import { raw, type SafeHtml } from '../../core/html';

export function sparkBars(values: readonly number[], color: string, goal?: number): SafeHtml {
  const n = values.length || 1;
  const max = Math.max(goal ?? 0, 1, ...values);
  const band = 100 / n;
  const bars = values
    .map((v, i) => {
      const h = Math.max(v > 0 ? 1.5 : 0, (v / max) * 38);
      return `<rect x="${(i * band + band * 0.17).toFixed(2)}" y="${(40 - h).toFixed(2)}" width="${(band * 0.66).toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/>`;
    })
    .join('');
  const goalY = goal ? (40 - (goal / max) * 38).toFixed(2) : null;
  const goalLine = goalY
    ? `<line x1="0" x2="100" y1="${goalY}" y2="${goalY}" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`
    : '';
  return raw(
    `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${bars}${goalLine}</svg>`,
  );
}

export interface SparkSeries {
  points: ReadonlyArray<{ t: number; v: number }>;
  color: string;
}

export function sparkLine(series: readonly SparkSeries[], t0: number, t1: number): SafeHtml {
  const values = series.flatMap((s) => s.points.map((p) => p.v));
  if (!values.length) return raw('');
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const x = (t: number) => (((t - t0) / (t1 - t0 || 1)) * 100).toFixed(2);
  const y = (v: number) => (38 - ((v - lo) / (hi - lo)) * 34).toFixed(2);
  const paths = series
    .filter((s) => s.points.length > 1)
    .map(
      (s) =>
        `<path d="${s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${y(p.v)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`,
    )
    .join('');
  return raw(
    `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`,
  );
}
