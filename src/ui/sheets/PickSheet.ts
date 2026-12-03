import type { DateKey } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { compareByName, matchesSearch } from '../../domain/foodLibrary';
import { dishPerPortion, type FoodIdentity, isFruitVeg, type MealId, unitOf } from '../../domain/nutrition';
import { brandPrefix, fruitVegDot, sheetHeader } from '../components';
import { ICONS } from '../icons';
import { MEAL_LABELS } from '../labels';
import { loadSampleLibrary } from '../shared';
import type { ActionData, AppContext, Sheet } from '../types';
import { AmountSheet } from './AmountSheet';
import { FoodSheet } from './FoodSheet';

interface PickItem extends FoodIdentity {
  type: 'f' | 'd';
  id: string;
  kcal: number;
  fruitVeg: boolean;
  sub: SafeHtml;
}

/** Chooses a food or dish to add to a meal. Recently used items come first. */
export class PickSheet implements Sheet {
  /** Stays put while the results change, so the search field never slides under the keyboard. */
  readonly tall = true;
  query = '';
  private readonly lastUsed: ReadonlyMap<string, DateKey>;

  constructor(
    private readonly ctx: AppContext,
    readonly meal: MealId,
  ) {
    this.lastUsed = lastUsedMap(ctx.store.data.days);
  }

  render(): SafeHtml {
    return html`${sheetHeader(`${MEAL_LABELS[this.meal]} hinzufügen`)}<input id="qa" class="search" type="search" placeholder="Lebensmittel, Marke oder Gericht suchen" value="${this.query}" autocomplete="off"><div id="al">${this.list()}</div>`;
  }

  private list(): SafeHtml {
    const { foods, dishes } = this.ctx.store.data;
    if (!Object.keys(foods).length && !Object.keys(dishes).length) {
      return html`<div class="empty"><p>Du hast noch keine Lebensmittel angelegt.</p><div class="acts"><button class="btn pri" data-act="newfood">Lebensmittel anlegen</button><button class="btn" data-act="seed">Beispiele laden</button></div></div>`;
    }
    const items: PickItem[] = [
      ...Object.entries(dishes).map(([id, d]) => {
        const per = dishPerPortion(d, foods);
        return {
          type: 'd' as const,
          id,
          name: d.name,
          kcal: per.k,
          fruitVeg: per.o > 0,
          sub: html`Gericht · pro Portion`,
        };
      }),
      ...Object.entries(foods).map(([id, f]) => {
        const u = unitOf(f);
        return {
          type: 'f' as const,
          id,
          name: f.name,
          brand: f.brand,
          kcal: f.k,
          fruitVeg: isFruitVeg(f),
          sub: html`${brandPrefix(f.brand)}<span class="nw">pro 100 ${u}</span>${f.pl && f.pg > 0 ? html` · <span class="nw">1 ${f.pl} = ${formatNumber(f.pg)} ${u}</span>` : ''}`,
        };
      }),
    ].filter((item) => matchesSearch(item, this.query));
    const used = (item: PickItem) => this.lastUsed.get(`${item.type}:${item.id}`) ?? '';
    items.sort((a, b) => used(b).localeCompare(used(a)) || compareByName(a, b));
    const q = this.query.trim();
    return html`${
      items.length
        ? html`<ul class="list">${items.map(
            (item) =>
              html`<li><button class="row" data-act="pick" data-t="${item.type}" data-id="${item.id}"><span class="rn">${fruitVegDot(item.fruitVeg)}${item.name}</span><span class="rs">${item.sub}</span><span class="rk">${formatNumber(item.kcal)}<small> kcal</small></span></button></li>`,
          )}</ul>`
        : html`<p class="hint">Nichts gefunden.</p>`
    }<button class="btn wide ghost" data-act="newfood">${ICONS.plus}<span>${q ? `„${q}“ neu anlegen` : 'Neues Lebensmittel anlegen'}</span></button>`;
  }

  handleAction(action: string, data: ActionData): boolean {
    switch (action) {
      case 'pick': {
        const sheet = AmountSheet.forNew(this.ctx, this, data.t === 'd' ? 'd' : 'f', data.id ?? '');
        if (sheet) this.ctx.sheets.open(sheet);
        return true;
      }
      case 'newfood':
        this.ctx.sheets.open(new FoodSheet(this.ctx, null, this), 'fe-name');
        return true;
      case 'seed':
        loadSampleLibrary(this.ctx);
        return true;
      default:
        return false;
    }
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id !== 'qa') return false;
    this.query = element.value;
    document.getElementById('al')!.innerHTML = this.list().value;
    return true;
  }
}

/** Last day each food/dish was logged, keyed "f:<id>" / "d:<id>". */
function lastUsedMap(days: AppContext['store']['data']['days']): Map<string, DateKey> {
  const map = new Map<string, DateKey>();
  for (const [day, log] of Object.entries(days)) {
    for (const e of log.entries ?? []) {
      const key = `${e.t}:${e.ref}`;
      const prev = map.get(key);
      if (!prev || prev < day) map.set(key, day);
    }
  }
  return map;
}
