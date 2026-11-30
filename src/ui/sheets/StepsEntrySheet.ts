import type { DateKey } from '../../core/dates';
import { parseNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { deleteButton, sheetHeader } from '../components';
import type { AppContext, Sheet } from '../types';

/** Enters or corrects the steps of one day by hand. */
export class StepsEntrySheet implements Sheet {
  private readonly isNew: boolean;
  private confirmDelete = false;
  private value: string;

  constructor(
    private readonly ctx: AppContext,
    private readonly day: DateKey,
  ) {
    const current = ctx.store.data.steps[day];
    this.isNew = current == null;
    this.value = current == null ? '' : String(current);
  }

  render(): SafeHtml {
    return html`${sheetHeader(this.isNew ? 'Schritte eintragen' : 'Schritte bearbeiten')}<div class="grid2"><label class="f">Datum<input type="date" id="sd" value="${this.day}" max="${this.ctx.today()}"></label><label class="f">Schritte<input id="sv" inputmode="numeric" value="${this.value}" placeholder="0"></label></div><div class="acts end">${this.isNew ? '' : deleteButton('delSteps', this.confirmDelete)}<button class="btn pri" data-act="saveSteps">Speichern</button></div>`;
  }

  handleAction(action: string): boolean {
    const { ctx } = this;
    if (action === 'saveSteps') {
      const day = (document.getElementById('sd') as HTMLInputElement).value || ctx.today();
      const value = Math.round(parseNumber((document.getElementById('sv') as HTMLInputElement).value));
      if (day > ctx.today()) {
        ctx.toast('Das Datum liegt in der Zukunft');
        return true;
      }
      ctx.store.batch((data) => {
        if (!this.isNew && day !== this.day) delete data.steps[this.day];
        data.steps[day] = value;
      });
      ctx.sheets.close();
      ctx.render();
      ctx.toast('Gespeichert');
      return true;
    }
    if (action === 'delSteps') {
      if (!this.confirmDelete) {
        this.value = (document.getElementById('sv') as HTMLInputElement).value;
        this.confirmDelete = true;
        ctx.sheets.redraw();
        return true;
      }
      const previous = ctx.store.data.steps[this.day]!;
      ctx.store.remove('steps', this.day);
      ctx.sheets.close();
      ctx.render();
      ctx.toast('Gelöscht', () => {
        ctx.store.put('steps', this.day, previous);
        ctx.render();
      });
      return true;
    }
    return false;
  }
}
