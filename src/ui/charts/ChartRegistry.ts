import { html, type SafeHtml } from '../../core/html';
import { nearestIndex, renderBarChart, renderLineChart } from './render';
import type { ChartGeometry, ChartSpec } from './types';

interface Entry {
  spec: ChartSpec;
  selected: number | null;
  geometry: ChartGeometry | null;
}

/**
 * Collects the charts of the current view while it renders, then draws them at their
 * real pixel size once they are in the DOM, redraws on resize and handles tap/drag selection.
 */
export class ChartRegistry {
  private readonly entries = new Map<string, Entry>();
  private observers: ResizeObserver[] = [];

  /** Forget all charts (called before every render). */
  reset(): void {
    this.observers.forEach((o) => o.disconnect());
    this.observers = [];
    this.entries.clear();
  }

  /** Registers a chart and returns its container markup. */
  embed(id: string, spec: ChartSpec): SafeHtml {
    this.entries.set(id, { spec, selected: null, geometry: null });
    const legend = spec.legend?.length
      ? html`<div class="legend">${spec.legend.map(([color, label]) => html`<span><i style="background:${color}"></i>${label}</span>`)}</div>`
      : '';
    return html`<div class="chart"><div class="ro" id="ro-${id}" aria-live="polite">${spec.readout(null)}</div><div class="fig" data-chart="${id}" style="height:${spec.height ?? 230}px"><svg role="img" aria-label="${spec.title}"></svg></div>${legend}</div>`;
  }

  /** Draws all registered charts found under `root`. */
  mount(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>('.fig[data-chart]').forEach((fig) => {
      const id = fig.dataset.chart!;
      const svg = fig.querySelector('svg');
      if (!svg || !this.entries.has(id)) return;
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.draw(id, svg));
        observer.observe(fig);
        this.observers.push(observer);
      } else this.draw(id, svg);
      const select = (event: PointerEvent) => this.select(id, svg, event.clientX);
      svg.addEventListener('pointerdown', select);
      svg.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'mouse' || event.buttons) select(event);
      });
    });
  }

  private draw(id: string, svg: SVGSVGElement): void {
    const entry = this.entries.get(id);
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (!entry || !width || !height) return;
    const rendered =
      entry.spec.kind === 'bars'
        ? renderBarChart(entry.spec, width, height, entry.selected)
        : renderLineChart(entry.spec, width, height, entry.selected);
    entry.geometry = rendered.geometry;
    svg.innerHTML = rendered.svg;
  }

  private select(id: string, svg: SVGSVGElement, clientX: number): void {
    const entry = this.entries.get(id);
    if (!entry?.geometry) return;
    entry.selected = nearestIndex(entry.geometry, clientX - svg.getBoundingClientRect().left);
    this.draw(id, svg);
    const readout = document.getElementById(`ro-${id}`);
    if (readout) readout.innerHTML = entry.spec.readout(entry.selected).value;
  }
}
