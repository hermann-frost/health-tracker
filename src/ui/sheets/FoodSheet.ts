import { formatNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import {
  checkFoodValues,
  EMPTY_FOOD_INPUT,
  findDuplicate,
  foodFromInput,
  type FoodInput,
  foodLabel,
  inputFromFood,
  knownBrands,
} from '../../domain/foodLibrary';
import {
  MAX_BRAND_LENGTH,
  MAX_FRUIT_VEG,
  MAX_NAME_LENGTH,
  type MealId,
  type NutrientKey,
} from '../../domain/nutrition';
import { deleteButton, sheetHeader } from '../components';
import type { ActionData, AppContext, Sheet } from '../types';
import { AmountSheet } from './AmountSheet';

/** Rows in the order of the nutrition table on food packaging. */
const ROWS: ReadonlyArray<[Exclude<NutrientKey, 'o'>, string, string]> = [
  ['k', 'Energie', 'kcal'],
  ['f', 'Fett', 'g'],
  ['sf', 'davon gesättigte Fettsäuren', 'g'],
  ['c', 'Kohlenhydrate', 'g'],
  ['s', 'davon Zucker', 'g'],
  ['b', 'Ballaststoffe', 'g'],
  ['p', 'Eiweiß (Protein)', 'g'],
];

/** Rows that are part of the row above ("davon …"), shown indented. */
const PART_OF: Partial<Record<NutrientKey, NutrientKey>> = { sf: 'f', s: 'c' };

/** Text fields of the form, by element id. */
const TEXT_FIELDS: ReadonlyArray<[id: string, key: Exclude<keyof FoodInput, 'u' | 'og'>]> = [
  ['fe-name', 'name'],
  ['fe-brand', 'brand'],
  ['fe-pl', 'pl'],
  ['fe-pg', 'pg'],
  ['fe-o', 'o'],
  ...ROWS.map(([key]) => [`fe-${key}`, key] as [string, typeof key]),
];

/** Creates or edits a food (name, brand, nutrients per 100 g/ml, portion) in the library. */
export class FoodSheet implements Sheet {
  private readonly draft: FoodInput;
  private confirmDelete = false;

  constructor(
    private readonly ctx: AppContext,
    private readonly id: string | null,
    /** Set when opened from the "add to meal" sheet: after saving, continue with the amount. */
    readonly previous?: Sheet & { meal: MealId; query: string },
  ) {
    const food = id ? ctx.store.data.foods[id] : undefined;
    this.draft = food ? inputFromFood(food) : { ...EMPTY_FOOD_INPUT, name: previous?.query.trim() ?? '' };
  }

  render(): SafeHtml {
    const d = this.draft;
    return html`${sheetHeader(this.id ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel', Boolean(this.previous))}
      <label class="f" for="fe-name">Name</label><input id="fe-name" value="${d.name}" placeholder="z. B. Haferflocken" maxlength="${MAX_NAME_LENGTH}" autocomplete="off" enterkeyhint="next">
      <label class="f" for="fe-brand">Marke (optional)</label><input id="fe-brand" value="${d.brand}" placeholder="z. B. Kölln" maxlength="${MAX_BRAND_LENGTH}" list="fe-brands" autocomplete="off" enterkeyhint="next"><datalist id="fe-brands">${knownBrands(this.ctx.store.data.foods).map((brand) => html`<option value="${brand}"></option>`)}</datalist>
      <div class="f">Nährwerte bezogen auf</div><div class="seg"><button data-act="fu" data-u="g" class="${d.u === 'g' ? 'on' : ''}">100 g</button><button data-act="fu" data-u="ml" class="${d.u === 'ml' ? 'on' : ''}">100 ml</button></div>
      <div class="label"><div class="lh"><b>Nährwerte</b><span>pro 100 ${d.u}</span></div>${ROWS.map(
        ([key, label, unit], i) =>
          html`<label class="r${i ? '' : ' big'}${PART_OF[key] ? ' in' : ''}" for="fe-${key}"><span>${label}</span><span class="iu"><input id="fe-${key}" inputmode="decimal" value="${d[key]}" placeholder="0"><em>${unit}</em></span></label>`,
      )}</div>
      <p class="hint" id="fe-hint">${this.hint()}</p>
      <button class="tog" data-act="og" aria-pressed="${d.og ? 'true' : 'false'}"><span><b>Zählt zu Obst &amp; Gemüse</b><small>Die Menge geht in deine Tagessumme Obst &amp; Gemüse ein.</small></span><span class="sw"></span></button>
      ${
        d.og
          ? html`<label class="r fv" for="fe-o"><span>Davon Obst &amp; Gemüse pro 100 ${d.u}<small>Bei Fertiggerichten nur der Anteil laut Zutatenliste, z. B. 22 g</small></span><span class="iu"><input id="fe-o" inputmode="decimal" value="${d.o}" placeholder="${MAX_FRUIT_VEG}"><em>g</em></span></label>`
          : ''
      }
      <div class="f">Portion (optional), damit du z. B. „1 Stück“ statt Gramm eintragen kannst</div>
      <div class="grid2 pl"><input id="fe-pl" value="${d.pl}" placeholder="z. B. Stück, Scheibe, EL" aria-label="Name der Portion" autocomplete="off"><span class="iu"><input id="fe-pg" inputmode="decimal" value="${d.pg}" placeholder="Menge" aria-label="Menge pro Portion"><em>${d.u}</em></span></div>
      <div class="acts end">${this.id ? deleteButton('delfood', this.confirmDelete) : ''}<button class="btn pri" data-act="savefood">Speichern</button></div>`;
  }

  private hint(): string {
    const check = checkFoodValues({ ...this.draft, o: this.draft.og ? this.draft.o : '' });
    switch (check.kind) {
      case 'saturatedExceedsFat':
        return 'Gesättigte Fettsäuren sind Teil des Fetts und können nicht mehr sein. Prüfe die Werte noch einmal.';
      case 'fruitVegAbove100':
        return `Von 100 ${this.draft.u} können höchstens ${MAX_FRUIT_VEG} g Obst & Gemüse sein. Mehr wird nicht gezählt.`;
      case 'sugarExceedsCarbs':
        return 'Zucker ist Teil der Kohlenhydrate und kann nicht größer sein. Prüfe die Werte noch einmal.';
      case 'kcalFromMacros':
        return `Aus den Werten ergeben sich ${formatNumber(check.kcal)} kcal. Das wird übernommen, wenn Energie leer bleibt.`;
      case 'kcalMismatch':
        return `Hinweis: Die Werte ergeben ${formatNumber(check.kcal)} kcal. Prüfe sie noch einmal.`;
      default:
        return 'Gleiche Reihenfolge wie die Nährwerttabelle auf der Verpackung. Leere Felder zählen als 0.';
    }
  }

  private readInputs(): void {
    for (const [id, key] of TEXT_FIELDS) {
      const input = document.getElementById(id) as HTMLInputElement | null;
      if (input) this.draft[key] = input.value;
    }
  }

  handleAction(action: string, data: ActionData): boolean {
    switch (action) {
      case 'fu':
        this.readInputs();
        this.draft.u = data.u === 'ml' ? 'ml' : 'g';
        this.ctx.sheets.redraw();
        return true;
      case 'og':
        this.readInputs();
        this.draft.og = !this.draft.og;
        // Switched on: the whole amount counts until the user enters less.
        if (this.draft.og && !this.draft.o.trim()) this.draft.o = String(MAX_FRUIT_VEG);
        this.ctx.sheets.redraw();
        return true;
      case 'savefood':
        this.save();
        return true;
      case 'delfood':
        this.remove();
        return true;
      default:
        return false;
    }
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (!element.id.startsWith('fe-')) return false;
    this.readInputs();
    document.getElementById('fe-hint')!.textContent = this.hint();
    return true;
  }

  private save(): void {
    this.readInputs();
    const { ctx } = this;
    const result = foodFromInput(this.draft, Date.now());
    if (!result.ok) {
      ctx.toast('Bitte einen Namen eingeben');
      document.getElementById('fe-name')?.focus();
      return;
    }
    const { food } = result;
    if (findDuplicate(ctx.store.data.foods, food, this.id)) {
      ctx.toast(`„${foodLabel(food)}“ gibt es schon`);
      document.getElementById(food.brand ? 'fe-brand' : 'fe-name')?.focus();
      return;
    }
    const id = this.id ?? newId('f');
    ctx.store.put('foods', id, food);
    ctx.render();
    const pick = this.previous;
    const next = pick ? AmountSheet.forNew(ctx, pick, 'f', id) : null;
    if (next) ctx.sheets.open(next);
    else ctx.sheets.close();
    ctx.toast(this.id ? 'Gespeichert' : `${foodLabel(food)} angelegt`);
  }

  private remove(): void {
    if (!this.confirmDelete) {
      this.readInputs();
      this.confirmDelete = true;
      this.ctx.sheets.redraw();
      return;
    }
    const food = this.id ? this.ctx.store.data.foods[this.id] : undefined;
    if (!this.id || !food) return;
    this.ctx.store.remove('foods', this.id);
    this.ctx.sheets.close();
    this.ctx.render();
    this.ctx.toast(`${foodLabel(food)} gelöscht`);
  }
}
