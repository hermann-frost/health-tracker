import { describe, expect, it } from 'vitest';
import { html } from '../../../src/core/html';
import { nearestIndex, renderBarChart, renderLineChart } from '../../../src/ui/charts/render';
import type { BarChartSpec, LineChartSpec } from '../../../src/ui/charts/types';

const readout = () => html``;

describe('renderBarChart', () => {
  const spec: BarChartSpec = {
    kind: 'bars',
    title: 'Schritte',
    labels: ['Mo', 'Di', 'Mi'],
    stacks: [{ color: 'var(--stp)', values: [8000, 12000, 0] }],
    goal: 10000,
    goalLabel: 'Ziel',
    readout,
  };

  it('draws one bar per non-zero value, the goal line and escaped labels', () => {
    const { svg, geometry } = renderBarChart({ ...spec, labels: ['<b>', 'Di', 'Mi'] }, 360, 230, null);
    expect(svg.match(/<rect /g)).toHaveLength(2);
    expect(svg).toContain('class="goal"');
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).not.toContain('<b>');
    expect(geometry).toMatchObject({ kind: 'bars', count: 3 });
  });

  it('dims other bars when one is selected', () => {
    expect(renderBarChart(spec, 360, 230, 1).svg).toContain('opacity');
  });

  it('maps x positions to bar indexes', () => {
    const { geometry } = renderBarChart(spec, 360, 230, null);
    if (geometry.kind !== 'bars') throw new Error('expected bars');
    expect(nearestIndex(geometry, geometry.left + 1)).toBe(0);
    expect(nearestIndex(geometry, geometry.left + geometry.bandWidth * 1.5)).toBe(1);
    expect(nearestIndex(geometry, 10_000)).toBe(2);
    expect(nearestIndex(geometry, -50)).toBe(0);
    expect(nearestIndex({ kind: 'bars', left: 0, bandWidth: 10, count: 0 }, 5)).toBeNull();
  });
});

describe('renderLineChart', () => {
  const t0 = Date.UTC(2026, 10, 1);
  const day = 86_400_000;
  const spec: LineChartSpec = {
    kind: 'line',
    title: 'Gewicht',
    items: [0, 5, 10].map((d, i) => ({ t: t0 + d * day, values: { kg: 84 - i } })),
    series: [{ key: 'kg', color: 'var(--kg)' }],
    trend: [
      { t: t0, v: 84 },
      { t: t0 + 10 * day, v: 82 },
    ],
    refs: [{ value: 80, label: 'Ziel 80' }],
    t0,
    t1: t0 + 10 * day,
    readout,
  };

  it('draws the series, the trend, reference lines and points', () => {
    const { svg, geometry } = renderLineChart(spec, 360, 230, null);
    expect(svg).toContain('<path');
    expect(svg).toContain('Ziel 80');
    expect(svg.match(/<circle /g)!.length).toBeGreaterThanOrEqual(3);
    if (geometry.kind !== 'line') throw new Error('expected line');
    expect(geometry.xs).toHaveLength(3);
    expect(geometry.xs[0]).toBeLessThan(geometry.xs[1]!);
  });

  it('finds the nearest point', () => {
    const { geometry } = renderLineChart(spec, 360, 230, null);
    if (geometry.kind !== 'line') throw new Error('expected line');
    expect(nearestIndex(geometry, geometry.xs[2]! - 3)).toBe(2);
    expect(nearestIndex({ kind: 'line', xs: [] }, 5)).toBeNull();
  });

  it('skips missing values', () => {
    const sparse = { ...spec, items: [...spec.items, { t: t0 + 3 * day, values: { kg: null } }] };
    expect(() => renderLineChart(sparse, 360, 230, 3)).not.toThrow();
  });
});
