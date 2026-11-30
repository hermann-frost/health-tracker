import { currentTime } from '../../core/dates';
import { parseNumber, toInputValue } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import { isPlausibleWeight, sortedWeights } from '../../domain/weight';
import { deleteButton, sheetHeader } from '../components';
import type { AppContext, Sheet } from '../types';

interface WeightDraft {
  date: string;
  time: string;
  kg: string;
  note: string;
}

export class WeightSheet implements Sheet {
  private confirmDelete = false;

  private constructor(
    private readonly ctx: AppContext,
    private readonly id: string | null,
    private readonly draft: WeightDraft,
  ) {}

  static create(ctx: AppContext): WeightSheet {
    const last = sortedWeights(ctx.store.data.weights).pop();
    return new WeightSheet(ctx, null, {
      date: ctx.today(),
      time: currentTime(),
      kg: last ? toInputValue(last.kg) : '',
      note: '',
    });
  }

  static edit(ctx: AppContext, id: string): WeightSheet | null {
    const w = ctx.store.data.weights[id];
    return w
      ? new WeightSheet(ctx, id, { date: w.date, time: w.time, kg: toInputValue(w.kg), note: w.note })
      : null;
  }

  render(): SafeHtml {
    const d = this.draft;
    return html`${sheetHeader(this.id ? 'Messung bearbeiten' : 'Gewicht eintragen')}<div class="grid2"><label class="f">Datum<input type="date" id="kg-date" value="${d.date}" max="${this.ctx.today()}"></label><label class="f">Uhrzeit<input type="time" id="kg-time" value="${d.time}"></label></div><label class="f" for="kg-v">Gewicht</label><span class="iu big"><input id="kg-v" inputmode="decimal" value="${d.kg}" placeholder="0"><em>kg</em></span><label class="f" for="kg-note">Notiz (optional)</label><input id="kg-note" value="${d.note}" placeholder="z. B. morgens nüchtern" autocomplete="off"><div class="acts end">${this.id ? deleteButton('delW', this.confirmDelete) : ''}<button class="btn pri" data-act="saveW">Speichern</button></div>`;
  }

  private readInputs(): void {
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
    this.draft.date = value('kg-date') ?? this.draft.date;
    this.draft.time = value('kg-time') ?? this.draft.time;
    this.draft.kg = value('kg-v') ?? this.draft.kg;
    this.draft.note = value('kg-note') ?? this.draft.note;
  }

  handleAction(action: string): boolean {
    const { ctx } = this;
    if (action === 'saveW') {
      this.readInputs();
      const kg = parseNumber(this.draft.kg);
      if (!isPlausibleWeight(kg)) {
        ctx.toast('Bitte ein Gewicht zwischen 20 und 400 kg eingeben');
        return true;
      }
      if (!this.draft.date || this.draft.date > ctx.today()) {
        ctx.toast('Bitte ein gültiges Datum wählen');
        return true;
      }
      ctx.store.put('weights', this.id ?? newId('k'), {
        date: this.draft.date,
        time: this.draft.time,
        kg: Math.round(kg * 100) / 100,
        note: this.draft.note.trim().slice(0, 200),
      });
      ctx.sheets.close();
      if (ctx.state.view !== 'home') {
        ctx.state.view = 'body';
        ctx.state.bodyTab = 'weight';
      }
      ctx.render();
      ctx.toast('Gewicht gespeichert');
      return true;
    }
    if (action === 'delW') {
      if (!this.confirmDelete) {
        this.readInputs();
        this.confirmDelete = true;
        ctx.sheets.redraw();
        return true;
      }
      if (!this.id) return true;
      const id = this.id;
      const removed = ctx.store.data.weights[id]!;
      ctx.store.remove('weights', id);
      ctx.sheets.close();
      ctx.render();
      ctx.toast('Messung gelöscht', () => {
        ctx.store.put('weights', id, removed);
        ctx.render();
      });
      return true;
    }
    return false;
  }
}
