import { formatNumber, parseNumber, toInputValue } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import { foodLabel, matchesSearch, sortedByName } from '../../domain/foodLibrary';
import {
  type Dish,
  type DishItem,
  dishTotal,
  ingredientOf,
  isFruitVeg,
  portionCount,
  scaleNutrients,
  unitOf,
} from '../../domain/nutrition';
import { brandPrefix, deleteButton, fruitVegDot, nutritionLabel, sheetHeader } from '../components';
import { ICONS } from '../icons';
import type { ActionData, AppContext, Sheet } from '../types';

/** Creates or edits a dish (recipe) from foods in the library. */
export class DishSheet implements Sheet {
  private readonly draft: { name: string; n: number; items: DishItem[] };
  private picking = false;
  private query = '';
  private confirmDelete = false;

  constructor(
    private readonly ctx: AppContext,
    private readonly id: string | null,
  ) {
    const dish = id ? ctx.store.data.dishes[id] : undefined;
    this.draft = dish
      ? { name: dish.name, n: portionCount(dish), items: dish.items.map((it) => ({ ...it })) }
      : { name: '', n: 1, items: [] };
  }

  render(): SafeHtml {
    const { draft } = this;
    const { foods } = this.ctx.store.data;
    const n = draft.n;
    return html`${sheetHeader(this.id ? 'Gericht bearbeiten' : 'Neues Gericht')}
      <label class="f" for="de-name">Name</label><input id="de-name" value="${draft.name}" placeholder="z. B. Overnight Oats" autocomplete="off">
      <div class="f">Das Rezept ergibt</div><div class="step"><button class="icon" data-act="dn" data-v="-1" aria-label="Weniger Portionen">${ICONS.minus}</button><span><b>${formatNumber(n)}</b> ${n === 1 ? 'Portion' : 'Portionen'}</span><button class="icon" data-act="dn" data-v="1" aria-label="Mehr Portionen">${ICONS.plus}</button></div>
      <div class="f">Zutaten für das ganze Rezept</div>
      <ul class="ings">${
        draft.items.length
          ? draft.items.map((item, i) => {
              const food = foods[item.id];
              const fruitVeg = food ? isFruitVeg(food) : item.per.o > 0;
              const shown = food ?? item;
              return html`<li><span class="rn">${fruitVegDot(fruitVeg)}${shown.name}${shown.brand ? html` <small class="brand-name">${shown.brand}</small>` : ''}${food ? '' : html` <small>gelöscht</small>`}</span><span class="iu sm"><input id="dg-${i}" data-i="${i}" inputmode="decimal" value="${toInputValue(item.g)}" aria-label="Menge ${foodLabel(shown)}"><em>${food ? unitOf(food) : item.u}</em></span><button class="icon sm" data-act="dri" data-i="${i}" aria-label="${foodLabel(shown)} entfernen">${ICONS.close}</button></li>`;
            })
          : html`<li class="hint">Noch keine Zutaten.</li>`
      }</ul>
      ${
        this.picking
          ? html`<div class="pickbox"><input id="dq" class="search" type="search" placeholder="Zutat suchen" value="${this.query}" autocomplete="off"><div id="dpl">${this.ingredientList()}</div></div>`
          : html`<button class="btn wide ghost" data-act="dpick">${ICONS.plus}<span>Zutat hinzufügen</span></button>`
      }
      <div class="label" id="de-lab">${this.totals()}</div>
      <div class="acts end">${this.id ? deleteButton('deldish', this.confirmDelete) : ''}<button class="btn pri" data-act="savedish">Speichern</button></div>`;
  }

  private totals(): SafeHtml {
    const total = dishTotal(this.draft, this.ctx.store.data.foods);
    const n = this.draft.n;
    return html`${nutritionLabel(scaleNutrients(total, 1 / n), 'pro Portion')}<div class="r tot"><span>Ganzes Gericht${n > 1 ? ` (${formatNumber(n)} Portionen)` : ''}</span><span>${formatNumber(total.k)} kcal</span></div>`;
  }

  private ingredientList(): SafeHtml {
    const { foods } = this.ctx.store.data;
    if (!Object.keys(foods).length)
      return html`<p class="hint">Lege zuerst unter „Lebensmittel“ etwas an.</p>`;
    const list = sortedByName(foods).filter(([, f]) => matchesSearch(f, this.query));
    if (!list.length) return html`<p class="hint">Nichts gefunden.</p>`;
    return html`<ul class="list">${list.map(
      ([id, f]) =>
        html`<li><button class="row" data-act="ding" data-id="${id}"><span class="rn">${fruitVegDot(isFruitVeg(f))}${f.name}</span><span class="rs">${brandPrefix(f.brand)}<span class="nw">pro 100 ${unitOf(f)}</span></span><span class="rk">${formatNumber(f.k)}<small> kcal</small></span></button></li>`,
    )}</ul>`;
  }

  private readInputs(): void {
    const name = document.getElementById('de-name') as HTMLInputElement | null;
    if (name) this.draft.name = name.value;
    this.draft.items.forEach((item, i) => {
      const input = document.getElementById(`dg-${i}`) as HTMLInputElement | null;
      if (input) item.g = parseNumber(input.value);
    });
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx, draft } = this;
    switch (action) {
      case 'dn':
        this.readInputs();
        draft.n = Math.max(1, draft.n + Number(data.v));
        ctx.sheets.redraw();
        return true;
      case 'dpick':
        this.readInputs();
        this.picking = true;
        ctx.sheets.redraw('dq');
        return true;
      case 'ding': {
        this.readInputs();
        const food = ctx.store.data.foods[data.id ?? ''];
        if (!food) return true;
        draft.items.push(ingredientOf(data.id!, food, food.pg > 0 ? food.pg : 100));
        this.picking = false;
        this.query = '';
        ctx.sheets.redraw(`dg-${draft.items.length - 1}`);
        return true;
      }
      case 'dri':
        this.readInputs();
        draft.items.splice(Number(data.i), 1);
        ctx.sheets.redraw();
        return true;
      case 'savedish':
        this.save();
        return true;
      case 'deldish':
        this.remove();
        return true;
      default:
        return false;
    }
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id === 'dq') {
      this.query = element.value;
      document.getElementById('dpl')!.innerHTML = this.ingredientList().value;
      return true;
    }
    if (element.id.startsWith('dg-')) {
      const item = this.draft.items[Number(element.dataset.i)];
      if (item) item.g = parseNumber(element.value);
      document.getElementById('de-lab')!.innerHTML = this.totals().value;
      return true;
    }
    return false;
  }

  private save(): void {
    this.readInputs();
    const { ctx, draft } = this;
    const name = draft.name.trim();
    if (!name) {
      ctx.toast('Bitte einen Namen eingeben');
      document.getElementById('de-name')?.focus();
      return;
    }
    const { foods } = ctx.store.data;
    const items: DishItem[] = draft.items
      .map((item) => {
        const food = foods[item.id];
        return food ? ingredientOf(item.id, food, item.g) : item;
      })
      .filter((item) => item.g > 0);
    if (!items.length) {
      ctx.toast('Füge mindestens eine Zutat mit Menge hinzu');
      return;
    }
    const dish: Dish = { name, n: draft.n, items, ts: Date.now() };
    ctx.store.put('dishes', this.id ?? newId('d'), dish);
    ctx.sheets.close();
    ctx.render();
    ctx.toast(this.id ? 'Gespeichert' : `${name} angelegt`);
  }

  private remove(): void {
    if (!this.confirmDelete) {
      this.readInputs();
      this.confirmDelete = true;
      this.ctx.sheets.redraw();
      return;
    }
    if (!this.id) return;
    this.ctx.store.remove('dishes', this.id);
    this.ctx.sheets.close();
    this.ctx.render();
    this.ctx.toast(`${this.draft.name} gelöscht`);
  }
}
