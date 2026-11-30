/** Small reusable pieces of markup. */
import { formatNumber } from '../core/format';
import { html, type HtmlValue, type SafeHtml } from '../core/html';
import { type Nutrients } from '../domain/nutrition';
import { RANGE_KEYS, type RangeState, type ResolvedRange } from '../domain/ranges';
import { ICONS } from './icons';
import { RANGE_LABELS } from './labels';
import type { RangeSection } from './types';

/** Title bar of a bottom sheet; `subtitle` is shown small below the title (e.g. a brand). */
export function sheetHeader(title: HtmlValue, withBack = false, subtitle?: string): SafeHtml {
  return html`<div class="sh">${withBack ? html`<button class="x" data-act="back" aria-label="Zurück">${ICONS.back}</button>` : ''}<h2 id="sheet-title">${title}${subtitle ? html`<small>${subtitle}</small>` : ''}</h2><button class="x" data-act="close" aria-label="Schließen">${ICONS.close}</button></div>`;
}

/** Brand at the start of a list row's detail line, e.g. "Arla · pro 100 g". */
export function brandPrefix(brand: string | undefined): SafeHtml {
  return brand ? html`<span class="nw brand-name">${brand}</span> · ` : html``;
}

export function rangePicker(
  section: RangeSection,
  state: RangeState,
  range: ResolvedRange,
  today: string,
): SafeHtml {
  return html`<div class="ranges" role="group" aria-label="Zeitraum">${RANGE_KEYS.map(
    (key) =>
      html`<button class="${state.key === key ? 'on' : ''}" data-act="rng" data-s="${section}" data-k="${key}">${RANGE_LABELS[key]}</button>`,
  )}</div>${
    state.key === 'custom'
      ? html`<div class="custom"><label>Von<input type="date" id="rf-${section}" value="${range.from}" max="${today}"></label><label>Bis<input type="date" id="rt-${section}" value="${range.to}" max="${today}"></label></div>`
      : ''
  }`;
}

export interface Stat {
  label: string;
  value: HtmlValue;
  note?: string;
}

export function statsGrid(stats: readonly Stat[]): SafeHtml {
  return html`<div class="stats">${stats.map(
    (s) =>
      html`<div><small>${s.label}</small><b>${s.value}</b>${s.note ? html`<em>${s.note}</em>` : ''}</div>`,
  )}</div>`;
}

export function emptyState(message: string): SafeHtml {
  return html`<div class="nodata">${message}</div>`;
}

const dot = (color: string) => html`<i class="dot" style="background:var(--${color})"></i>`;

/** Nutrition table styled like the label on food packaging. */
export function nutritionLabel(n: Nutrients, heading: string): SafeHtml {
  return html`<div class="lh"><b>Nährwerte</b><span>${heading}</span></div>
    <div class="r big"><span>Energie</span><span>${formatNumber(n.k)} kcal</span></div>
    <div class="r"><span>${dot('f')}Fett</span><span>${formatNumber(n.f, 1)} g</span></div>
    <div class="r in"><span>davon gesättigte Fettsäuren</span><span>${formatNumber(n.sf, 1)} g</span></div>
    <div class="r"><span>${dot('c')}Kohlenhydrate</span><span>${formatNumber(n.c, 1)} g</span></div>
    <div class="r in"><span>davon Zucker</span><span>${formatNumber(n.s, 1)} g</span></div>
    <div class="r"><span>${dot('fib')}Ballaststoffe</span><span>${formatNumber(n.b, 1)} g</span></div>
    <div class="r"><span>${dot('p')}Protein</span><span>${formatNumber(n.p, 1)} g</span></div>
    ${n.o > 0 ? html`<div class="r og"><span>${dot('veg')}Obst &amp; Gemüse</span><span>${formatNumber(n.o)} g</span></div>` : ''}`;
}

export const fruitVegDot = (show: boolean): SafeHtml | '' =>
  show ? html`<i class="ogd" title="Obst &amp; Gemüse"></i>` : '';

export function deleteButton(action: string, confirming: boolean): SafeHtml {
  return html`<button class="btn danger" data-act="${action}">${confirming ? 'Wirklich löschen?' : 'Löschen'}</button>`;
}
