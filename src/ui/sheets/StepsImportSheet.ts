import { labelFull } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { parseStepsText } from '../../domain/steps';
import { sheetHeader } from '../components';
import type { AppContext, Sheet } from '../types';

/** Shows step values found in pasted text and imports them after confirmation. */
export class StepsImportSheet implements Sheet {
  private rows: Array<[string, number]>;

  constructor(
    private readonly ctx: AppContext,
    private text: string,
  ) {
    this.rows = parseStepsText(text, ctx.today());
  }

  render(): SafeHtml {
    const steps = this.ctx.store.data.steps;
    const found = this.rows.length
      ? html`<p class="hint">Gefunden im kopierten Text:</p><ul class="list">${this.rows.map(
          ([day, value]) => {
            const before = steps[day];
            const note =
              before == null ? 'neu' : before === value ? 'unverändert' : `vorher ${formatNumber(before)}`;
            return html`<li><div class="row"><span class="rn">${labelFull(day)}</span><span class="rs">${note}</span><span class="rk">${formatNumber(value)}</span></div></li>`;
          },
        )}</ul><div class="acts end"><button class="btn pri" data-act="applyPaste">${this.rows.length} ${this.rows.length === 1 ? 'Tag' : 'Tage'} übernehmen</button></div>`
      : html`<p class="hint">In der Zwischenablage habe ich keine Schritte gefunden. Starte zuerst den Kurzbefehl, oder füge den Text hier ein. Jede Zeile braucht ein Datum und eine Zahl, z. B. „2026-11-28 8432“.</p>`;
    return html`${sheetHeader('Schritte aus Health')}${found}<div class="paste"><label class="f" for="pt">Text einfügen</label><textarea id="pt" placeholder="2026-11-28 8432">${this.text}</textarea></div>`;
  }

  handleAction(action: string): boolean {
    if (action !== 'applyPaste') return false;
    const { ctx } = this;
    const count = this.rows.length;
    ctx.store.batch((data) => {
      for (const [day, value] of this.rows) data.steps[day] = value;
    });
    ctx.sheets.close();
    if (ctx.state.view !== 'home') ctx.state.view = 'steps';
    ctx.render();
    ctx.toast(`${count} ${count === 1 ? 'Tag' : 'Tage'} übernommen`);
    return true;
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id !== 'pt') return false;
    this.text = element.value;
    this.rows = parseStepsText(this.text, this.ctx.today());
    const position = element.selectionStart ?? this.text.length;
    this.ctx.sheets.redraw('pt');
    const field = document.getElementById('pt') as HTMLTextAreaElement | null;
    field?.setSelectionRange(position, position);
    return true;
  }
}
