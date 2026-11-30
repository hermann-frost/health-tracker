import { formatNumber, parseNumber, toInputValue } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import {
  currentSnapshot,
  type DiaryEntry,
  dishPerPortion,
  type EntrySnapshot,
  type FoodIdentity,
  identityOf,
  isSnapshotOutdated,
  isWholePortion,
  MEAL_IDS,
  type MealId,
  type Nutrients,
  perGram,
  scaleNutrients,
  unitOf,
  ZERO_NUTRIENTS,
} from '../../domain/nutrition';
import { nutritionLabel, sheetHeader } from '../components';
import { MEAL_LABELS } from '../labels';
import { portionsText } from '../text';
import type { ActionData, AppContext, Sheet } from '../types';

interface AmountState {
  meal: MealId;
  type: 'f' | 'd';
  ref: string;
  /** Name and brand as stored in the entry */
  identity: FoodIdentity;
  /** Nutrients per gram/ml (foods) or per portion (dishes) */
  per: Nutrients;
  /** 'g', 'ml' or 'P' */
  unit: string;
  portionName: string;
  portionSize: number;
  /** Input mode for foods: by portion or by weight */
  mode: 'p' | 'g';
  value: string | number;
  editId?: string;
  /** True after "Aktuelle Werte übernehmen" (saved with the next "Speichern") */
  refreshed?: boolean;
}

/** Sets the amount and meal of a diary entry (new or existing). */
export class AmountSheet implements Sheet {
  private constructor(
    private readonly ctx: AppContext,
    private readonly s: AmountState,
    readonly previous?: Sheet,
  ) {}

  static forNew(
    ctx: AppContext,
    previous: Sheet & { meal: MealId },
    type: 'f' | 'd',
    id: string,
  ): AmountSheet | null {
    const { foods, dishes } = ctx.store.data;
    if (type === 'f') {
      const food = foods[id];
      if (!food) return null;
      const hasPortion = Boolean(food.pl) && food.pg > 0;
      return new AmountSheet(
        ctx,
        {
          meal: previous.meal,
          type,
          ref: id,
          identity: identityOf(food),
          per: perGram(food),
          unit: unitOf(food),
          portionName: food.pl,
          portionSize: food.pg,
          mode: hasPortion ? 'p' : 'g',
          value: hasPortion ? 1 : 100,
        },
        previous,
      );
    }
    const dish = dishes[id];
    if (!dish) return null;
    return new AmountSheet(
      ctx,
      {
        meal: previous.meal,
        type,
        ref: id,
        identity: { name: dish.name },
        per: dishPerPortion(dish, foods),
        unit: 'P',
        portionName: '',
        portionSize: 0,
        mode: 'p',
        value: 1,
      },
      previous,
    );
  }

  static forEntry(ctx: AppContext, entry: DiaryEntry): AmountSheet {
    const isFood = entry.t === 'f';
    const portionSize = parseNumber(entry.pg);
    const usePortion = isFood && isWholePortion(entry.q, portionSize);
    return new AmountSheet(ctx, {
      meal: entry.m || 's',
      type: entry.t,
      ref: entry.ref,
      identity: identityOf(entry),
      per: entry.per ?? ZERO_NUTRIENTS,
      unit: entry.u || 'g',
      portionName: entry.pl ?? '',
      portionSize,
      mode: isFood ? (usePortion ? 'p' : 'g') : 'p',
      value: isFood ? (usePortion ? entry.q / portionSize : entry.q) : entry.q,
      editId: entry.id,
    });
  }

  /** Quantity in the entry's unit (grams/ml or portions). */
  private quantity(): number {
    const v = parseNumber(this.s.value);
    return this.s.type === 'f' && this.s.mode === 'p' ? v * this.s.portionSize : v;
  }

  private heading(): string {
    const q = this.quantity();
    return this.s.type === 'd' ? `für ${portionsText(q)}` : `für ${formatNumber(q)} ${this.s.unit}`;
  }

  render(): SafeHtml {
    const { s } = this;
    const byPortion = s.type === 'd' || s.mode === 'p';
    const unitLabel = s.type === 'd' ? 'Portionen' : s.mode === 'p' ? s.portionName : s.unit;
    const quick = byPortion ? [0.5, 1, 1.5, 2] : s.unit === 'ml' ? [100, 200, 250, 500] : [50, 100, 150, 200];
    const modeSwitch =
      s.type === 'f' && s.portionSize > 0
        ? html`<div class="seg"><button data-act="unit" data-u="p" class="${s.mode === 'p' ? 'on' : ''}">${s.portionName}</button><button data-act="unit" data-u="g" class="${s.mode === 'g' ? 'on' : ''}">${s.unit}</button></div>`
        : '';
    return html`${sheetHeader(s.identity.name, !s.editId, s.identity.brand)}
      <label class="f" for="amt">Menge</label><div class="amtrow"><span class="iu big"><input id="amt" inputmode="decimal" enterkeyhint="done" value="${toInputValue(parseNumber(s.value))}"><em>${unitLabel}</em></span>${modeSwitch}</div>
      <div class="chips">${quick.map((n) => html`<button class="chip${parseNumber(s.value) === n ? ' on' : ''}" data-act="qv" data-v="${n}">${formatNumber(n, 1)}</button>`)}</div>
      ${this.updateNote()}
      <div class="label" id="amtl">${nutritionLabel(scaleNutrients(s.per, this.quantity()), this.heading())}</div>
      <div class="f">Mahlzeit</div><div class="chips">${MEAL_IDS.map((m) => html`<button class="chip${s.meal === m ? ' on' : ''}" data-act="meal" data-m="${m}">${MEAL_LABELS[m]}</button>`)}</div>
      <div class="acts end">${s.editId ? html`<button class="btn danger" data-act="delent">Entfernen</button>` : ''}<button class="btn pri" data-act="saveamt">${s.editId ? 'Speichern' : 'Hinzufügen'}</button></div>`;
  }

  private readInput(): void {
    const input = document.getElementById('amt') as HTMLInputElement | null;
    if (input) this.s.value = input.value;
  }

  /** What this entry stores about its food or dish. */
  private snapshot(): EntrySnapshot {
    const { s } = this;
    return {
      ...s.identity,
      per: s.per,
      u: s.unit,
      ...(s.portionSize > 0 ? { pl: s.portionName, pg: s.portionSize } : {}),
    };
  }

  /** Current values of the food or dish, if this is an existing entry and they have changed since. */
  private newerSnapshot(): EntrySnapshot | null {
    if (!this.s.editId) return null;
    const { foods, dishes } = this.ctx.store.data;
    const current = currentSnapshot({ t: this.s.type, ref: this.s.ref }, foods, dishes);
    return current && isSnapshotOutdated(this.snapshot(), current) ? current : null;
  }

  private updateNote(): SafeHtml | '' {
    const what = this.s.type === 'd' ? 'Das Gericht' : 'Das Lebensmittel';
    if (this.s.refreshed) {
      return html`<p class="note">Aktuelle Werte übernommen. Tippe auf Speichern, um den Eintrag zu ändern.</p>`;
    }
    return this.newerSnapshot()
      ? html`<div class="note">${what} wurde seit dem Eintragen geändert. Der Eintrag zeigt noch die Werte von damals.<button class="btn" data-act="refresh">Aktuelle Werte übernehmen</button></div>`
      : '';
  }

  /** Takes over the current values of the food or dish; the logged amount stays the same. */
  private refresh(): void {
    this.readInput();
    const current = this.newerSnapshot();
    if (!current) return;
    const { s } = this;
    const amount = this.quantity();
    s.identity = identityOf(current);
    s.per = current.per;
    s.unit = current.u;
    s.portionName = current.pl ?? '';
    s.portionSize = current.pg ?? 0;
    if (s.type === 'f') {
      s.mode = isWholePortion(amount, s.portionSize) ? 'p' : 'g';
      s.value = s.mode === 'p' ? amount / s.portionSize : amount;
    }
    s.refreshed = true;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { s } = this;
    switch (action) {
      case 'unit':
        this.readInput();
        if (data.u !== s.mode) {
          const v = parseNumber(s.value);
          s.value =
            data.u === 'g' ? Math.round(v * s.portionSize) : Math.round((v / s.portionSize) * 100) / 100;
          s.mode = data.u === 'g' ? 'g' : 'p';
        }
        break;
      case 'qv':
        s.value = Number(data.v);
        break;
      case 'meal':
        this.readInput();
        s.meal = data.m as MealId;
        break;
      case 'refresh':
        this.refresh();
        break;
      case 'saveamt':
        this.save();
        return true;
      case 'delent':
        this.remove();
        return true;
      default:
        return false;
    }
    this.ctx.sheets.redraw();
    return true;
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id !== 'amt') return false;
    this.s.value = element.value;
    document.getElementById('amtl')!.innerHTML = nutritionLabel(
      scaleNutrients(this.s.per, this.quantity()),
      this.heading(),
    ).value;
    document.querySelectorAll<HTMLElement>('[data-act=qv]').forEach((chip) => {
      chip.classList.toggle('on', parseNumber(chip.dataset.v) === parseNumber(element.value));
    });
    return true;
  }

  handleEnter(element: HTMLInputElement): boolean {
    if (element.id !== 'amt') return false;
    this.save();
    return true;
  }

  private save(): void {
    this.readInput();
    const { ctx, s } = this;
    const q = this.quantity();
    if (!(q > 0)) {
      ctx.toast('Bitte eine Menge eingeben');
      return;
    }
    const entry: DiaryEntry = {
      id: s.editId ?? newId('e'),
      t: s.type,
      ref: s.ref,
      ...s.identity,
      q: Math.round(q * 100) / 100,
      u: s.unit,
      per: s.per,
      m: s.meal,
    };
    if (s.type === 'f' && s.portionSize > 0) {
      entry.pl = s.portionName;
      entry.pg = s.portionSize;
    }
    const day = ctx.state.day;
    const existing = ctx.store.data.days[day];
    const entries = [...(existing?.entries ?? [])];
    const index = s.editId ? entries.findIndex((e) => e.id === s.editId) : -1;
    if (index >= 0) entries[index] = entry;
    else entries.push(entry);
    ctx.store.batch((data) => {
      data.days[day] = { ...existing, date: day, entries };
      // Show the meal the entry went into, also if it was collapsed.
      data.prefs.collapsedMeals = data.prefs.collapsedMeals.filter((meal) => meal !== entry.m);
    });
    ctx.sheets.close();
    ctx.render();
    ctx.toast(s.editId ? 'Gespeichert' : `${s.identity.name} hinzugefügt`);
  }

  private remove(): void {
    const { ctx, s } = this;
    const day = ctx.state.day;
    const existing = ctx.store.data.days[day];
    const entries = [...(existing?.entries ?? [])];
    const index = entries.findIndex((e) => e.id === s.editId);
    ctx.sheets.close();
    if (index < 0 || !existing) return;
    const [removed] = entries.splice(index, 1);
    ctx.store.put('days', day, { ...existing, entries });
    ctx.render();
    ctx.toast(`${removed!.name} entfernt`, () => {
      const current = ctx.store.data.days[day];
      const restored = [...(current?.entries ?? [])];
      restored.splice(Math.min(index, restored.length), 0, removed!);
      ctx.store.put('days', day, { ...current, date: day, entries: restored });
      ctx.render();
    });
  }
}
