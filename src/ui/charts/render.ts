/**
 * Pure SVG chart renderers. They return markup for the given pixel size, so the
 * charts are drawn at real size (crisp text, no scaling) and can be unit-tested.
 */
import { formatNumber } from '../../core/format';
import { escapeHtml } from '../../core/html';
import { niceTicks } from '../../core/math';
import type { BarChartSpec, ChartGeometry, LineChartSpec, RenderedChart } from './types';

const f1 = (v: number) => v.toFixed(1);
const NARROW_WIDTH = 520;

interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
  innerWidth: number;
  innerHeight: number;
}

function frame(width: number, height: number, marginLeft = 44): Frame {
  const m = { left: marginLeft, right: 12, top: 16, bottom: 26 };
  return { ...m, innerWidth: width - m.left - m.right, innerHeight: height - m.top - m.bottom };
}

function yAxis(
  fr: Frame,
  width: number,
  lo: number,
  hi: number,
  narrow: boolean,
  formatY?: (v: number) => string,
) {
  const ticks = niceTicks(lo, hi, narrow ? 3 : 4);
  const min = ticks[0]!;
  const max = ticks[ticks.length - 1]!;
  const y = (v: number) => fr.top + fr.innerHeight - ((v - min) / (max - min)) * fr.innerHeight;
  const svg = ticks
    .map(
      (v) =>
        `<line class="gl" x1="${fr.left}" x2="${width - fr.right}" y1="${f1(y(v))}" y2="${f1(y(v))}"/>` +
        `<text class="yl" x="${fr.left - 6}" y="${f1(y(v) + 4)}">${escapeHtml(formatY ? formatY(v) : formatNumber(v))}</text>`,
    )
    .join('');
  return { y, svg };
}

function edgeAnchor(index: number, count: number): string {
  if (count < 2) return '';
  if (index === 0) return ' style="text-anchor:start"';
  if (index === count - 1) return ' style="text-anchor:end"';
  return '';
}

function referenceLine(fr: Frame, width: number, y: number, label: string, color?: string): string {
  return (
    `<line class="goal" x1="${fr.left}" x2="${width - fr.right}" y1="${f1(y)}" y2="${f1(y)}"${color ? ` style="stroke:${color}"` : ''}/>` +
    `<text class="gt" x="${width - fr.right}" y="${f1(y - 5)}">${escapeHtml(label)}</text>`
  );
}

export function renderBarChart(
  spec: BarChartSpec,
  width: number,
  height: number,
  selected: number | null,
): RenderedChart {
  const narrow = width < NARROW_WIDTH;
  const fr = frame(width, height, spec.marginLeft);
  const count = spec.labels.length;
  const totals = spec.labels.map((_, i) => spec.stacks.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const hi = Math.max(spec.goal ?? 0, 1, ...totals) * 1.06;
  const axis = yAxis(fr, width, 0, hi, narrow, spec.formatY);
  const bandWidth = fr.innerWidth / Math.max(1, count);
  const barWidth = Math.max(1.5, Math.min(30, bandWidth * 0.68));
  const radius = barWidth > 6 ? 2.5 : 0;
  let svg = axis.svg;

  for (let i = 0; i < count; i++) {
    const cx = fr.left + bandWidth * (i + 0.5);
    const dim = selected !== null && selected !== i ? ' opacity=".35"' : '';
    let acc = 0;
    for (const stack of spec.stacks) {
      const v = stack.values[i] ?? 0;
      if (v <= 0) continue;
      const y0 = axis.y(acc);
      const y1 = axis.y(acc + v);
      svg += `<rect x="${f1(cx - barWidth / 2)}" y="${f1(y1)}" width="${f1(barWidth)}" height="${f1(Math.max(0.6, y0 - y1))}" rx="${radius}" fill="${stack.color}"${dim}/>`;
      acc += v;
    }
  }

  const labelCount = Math.min(count, narrow ? 4 : 7);
  for (let j = 0; j < labelCount; j++) {
    const i = labelCount === 1 ? 0 : Math.round((j * (count - 1)) / (labelCount - 1));
    svg += `<text class="xl" x="${f1(fr.left + bandWidth * (i + 0.5))}" y="${height - 6}"${edgeAnchor(j, labelCount)}>${escapeHtml(spec.labels[i])}</text>`;
  }
  if (spec.goal) svg += referenceLine(fr, width, axis.y(spec.goal), spec.goalLabel ?? 'Ziel');

  return { svg, geometry: { kind: 'bars', left: fr.left, bandWidth, count } };
}

export function renderLineChart(
  spec: LineChartSpec,
  width: number,
  height: number,
  selected: number | null,
): RenderedChart {
  const narrow = width < NARROW_WIDTH;
  const fr = frame(width, height, spec.marginLeft);
  const values: number[] = [];
  for (const item of spec.items) {
    for (const s of spec.series) {
      const v = item.values[s.key];
      if (v != null && Number.isFinite(v)) values.push(v);
    }
  }
  for (const r of spec.refs ?? []) values.push(r.value);
  for (const p of spec.trend ?? []) values.push(p.v);
  let lo = values.length ? Math.min(...values) : 0;
  let hi = values.length ? Math.max(...values) : 1;
  const pad = (hi - lo) * 0.1 || Math.max(1, Math.abs(hi) * 0.02);
  lo -= pad;
  hi += pad;
  const axis = yAxis(fr, width, lo, hi, narrow, spec.formatY);
  const span = spec.t1 - spec.t0 || 1;
  const x = (t: number) => fr.left + ((t - spec.t0) / span) * fr.innerWidth;
  let svg = axis.svg;

  for (const r of spec.refs ?? []) svg += referenceLine(fr, width, axis.y(r.value), r.label, r.color);
  if (spec.trend && spec.trend.length > 1) {
    const d = spec.trend.map((p, i) => `${i ? 'L' : 'M'}${f1(x(p.t))} ${f1(axis.y(p.v))}`).join('');
    svg += `<path d="${d}" fill="none" stroke="${spec.trendColor ?? 'currentColor'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  for (const s of spec.series) {
    const points = spec.items.filter((it) => {
      const v = it.values[s.key];
      return v != null && Number.isFinite(v);
    });
    const opacity = s.opacity ? ` opacity="${s.opacity}"` : '';
    if (points.length > 1 && s.line !== false) {
      const d = points
        .map((it, i) => `${i ? 'L' : 'M'}${f1(x(it.t))} ${f1(axis.y(it.values[s.key]!))}`)
        .join('');
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width ?? 2}" stroke-linejoin="round" stroke-linecap="round"${opacity}/>`;
    }
    if (points.length <= 120) {
      svg += points
        .map(
          (it) =>
            `<circle cx="${f1(x(it.t))}" cy="${f1(axis.y(it.values[s.key]!))}" r="${s.radius ?? 3}" fill="${s.color}"${opacity}/>`,
        )
        .join('');
    }
  }
  const sel = selected !== null ? spec.items[selected] : undefined;
  if (sel) {
    const cx = f1(x(sel.t));
    svg += `<line class="cur" x1="${cx}" x2="${cx}" y1="${fr.top}" y2="${fr.top + fr.innerHeight}"/>`;
    for (const s of spec.series) {
      const v = sel.values[s.key];
      if (v != null)
        svg += `<circle cx="${cx}" cy="${f1(axis.y(v))}" r="5.5" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/>`;
    }
  }
  const days = span / 86_400_000;
  const labelCount = narrow ? 3 : 5;
  for (let j = 0; j < labelCount; j++) {
    const t = spec.t0 + (span * j) / (labelCount - 1);
    const d = new Date(t);
    const label =
      days > 330
        ? d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' })
        : `${d.getDate()}.${d.getMonth() + 1}.`;
    svg += `<text class="xl" x="${f1(x(t))}" y="${height - 6}"${edgeAnchor(j, labelCount)}>${escapeHtml(label)}</text>`;
  }
  return { svg, geometry: { kind: 'line', xs: spec.items.map((it) => x(it.t)) } };
}

/** Index of the bar or point closest to the x position (in chart pixels). */
export function nearestIndex(geometry: ChartGeometry, x: number): number | null {
  if (geometry.kind === 'bars') {
    if (!geometry.count) return null;
    return Math.max(0, Math.min(geometry.count - 1, Math.floor((x - geometry.left) / geometry.bandWidth)));
  }
  let best: number | null = null;
  let bestDistance = Infinity;
  geometry.xs.forEach((px, i) => {
    const d = Math.abs(px - x);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
}
