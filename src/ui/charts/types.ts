import type { SafeHtml } from '../../core/html';

export interface ChartBase {
  /** Accessible name of the chart */
  title: string;
  /** Pixel height of the chart area (default 230) */
  height?: number;
  /** Left margin for y-axis labels (default 44) */
  marginLeft?: number;
  formatY?: (value: number) => string;
  /** [colour, label] pairs shown below the chart */
  legend?: ReadonlyArray<readonly [string, string]>;
  /** Text above the chart; `null` = nothing selected */
  readout(index: number | null): SafeHtml;
}

export interface BarStack {
  color: string;
  values: readonly number[];
}

export interface BarChartSpec extends ChartBase {
  kind: 'bars';
  /** One entry per bar (x-axis label) */
  labels: readonly string[];
  /** Stacked from bottom to top */
  stacks: readonly BarStack[];
  goal?: number;
  goalLabel?: string;
}

export interface LineSeries {
  /** Key in ChartItem.values */
  key: string;
  color: string;
  width?: number;
  /** Draw the connecting line (default true); dots are drawn up to 120 points */
  line?: boolean;
  radius?: number;
  opacity?: number;
}

export interface ChartItem {
  t: number;
  values: Readonly<Record<string, number | null | undefined>>;
}

export interface ReferenceLine {
  value: number;
  label: string;
  color?: string;
}

export interface LineChartSpec extends ChartBase {
  kind: 'line';
  items: readonly ChartItem[];
  series: readonly LineSeries[];
  /** Smoothed line drawn under the points */
  trend?: ReadonlyArray<{ t: number; v: number }>;
  trendColor?: string;
  refs?: readonly ReferenceLine[];
  /** Time range of the x-axis */
  t0: number;
  t1: number;
}

export type ChartSpec = BarChartSpec | LineChartSpec;

export type ChartGeometry =
  { kind: 'bars'; left: number; bandWidth: number; count: number } | { kind: 'line'; xs: readonly number[] };

export interface RenderedChart {
  svg: string;
  geometry: ChartGeometry;
}
