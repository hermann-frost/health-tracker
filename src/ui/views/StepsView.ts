import { addDays, eachDay, labelFull, labelShort } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { bucketize, resolveRange } from '../../domain/ranges';
import { bucketAverage, stepsStats } from '../../domain/steps';
import { readClipboardText } from '../../platform/share';
import { emptyState, rangePicker, statsGrid } from '../components';
import { ICONS } from '../icons';
import { STEPS_SHORTCUT_NAME } from '../labels';
import { StepsEntrySheet } from '../sheets/StepsEntrySheet';
import { StepsImportSheet } from '../sheets/StepsImportSheet';
import type { ActionData, AppContext, View } from '../types';

/** Steps per day: today vs. goal, statistics, chart and import from Apple Health. */
export class StepsView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const { ctx } = this;
    const steps = ctx.store.data.steps;
    const goal = ctx.goal('steps');
    const today = ctx.today();
    const todayValue = steps[today];
    const yesterday = steps[addDays(today, -1)];
    const state = ctx.state.ranges.steps;
    const range = resolveRange(state, today, Object.keys(steps));
    const { unit, buckets } = bucketize(range.from, range.to);
    const stats = stepsStats(steps, eachDay(range.from, range.to), goal);
    const values = buckets.map((b) => bucketAverage(steps, b));
    const progress = Math.min(100, ((todayValue ?? 0) / goal) * 100);
    const chart = ctx.charts.embed('steps', {
      kind: 'bars',
      title: 'Schritte',
      labels: buckets.map((b) => b.label),
      stacks: [{ color: 'var(--stp)', values }],
      goal,
      formatY: (v) => (v >= 1000 ? `${formatNumber(v / 1000, v % 1000 ? 1 : 0)} T` : formatNumber(v)),
      readout: (i) =>
        i === null
          ? html`Schritte pro Tag${unit === 'day' ? '' : ` (Ø je ${unit === 'week' ? 'Woche' : 'Monat'})`} · tippe auf einen Balken`
          : html`<b>${buckets[i]!.longLabel}</b> · ${values[i]! > 0 ? `${formatNumber(values[i]!)} Schritte${unit === 'day' ? '' : ' Ø/Tag'}` : 'keine Daten'}`,
    });
    const list = [...stats.loggedDays].reverse().slice(0, 90);
    const status =
      todayValue == null
        ? 'Heute noch nicht übernommen'
        : todayValue >= goal
          ? 'Ziel geschafft'
          : html`noch <b>${formatNumber(goal - todayValue)}</b> bis zum Ziel`;
    return html`<header class="top"><h1>Schritte</h1><button class="pill" data-act="stepsFetch">${ICONS.paste}<span>Schritte holen</span></button></header>
      <div class="card"><div class="cardrow"><div><div class="lbl">Heute</div><div class="big">${todayValue != null ? formatNumber(todayValue) : '–'}<small> / ${formatNumber(goal)}</small></div></div><button class="pill lite" data-act="stepsAdd">Eintragen</button></div><div class="prog"><span style="width:${progress.toFixed(1)}%;background:var(--stp)"></span></div><div class="chipline"><span>Gestern <b>${yesterday != null ? formatNumber(yesterday) : '–'}</b></span><span>${status}</span></div></div>
      ${rangePicker('steps', state, range, today)}
      ${statsGrid([
        { label: 'Ø pro Tag', value: stats.loggedDays.length ? formatNumber(stats.average) : '–' },
        { label: 'Gesamt', value: formatNumber(stats.total) },
        {
          label: 'Bester Tag',
          value: stats.bestDay ? formatNumber(stats.bestValue) : '–',
          note: stats.bestDay ? labelShort(stats.bestDay) : '',
        },
        { label: 'Ziel erreicht', value: `${stats.goalDays} / ${stats.loggedDays.length}`, note: 'Tage' },
      ])}
      ${stats.loggedDays.length ? chart : emptyState('Noch keine Schritte in diesem Zeitraum. Hol sie mit „Schritte holen“ oder trag sie ein.')}
      ${
        list.length
          ? html`<h2 class="sec">Tage</h2><ul class="list">${list.map((d) => {
              const v = steps[d] ?? 0;
              return html`<li><button class="row" data-act="stepsEdit" data-k="${d}"><span class="rn">${labelFull(d)}</span><span class="rs">${v >= goal ? 'Ziel erreicht' : `${formatNumber(Math.round((v / goal) * 100))} % vom Ziel`}</span><span class="rk">${formatNumber(v)}</span></button></li>`;
            })}</ul>`
          : ''
      }
      ${this.shortcutHelp()}`;
  }

  private shortcutHelp(): SafeHtml {
    return html`<details class="help"><summary>Kurzbefehl „${STEPS_SHORTCUT_NAME}“ einrichten</summary>
      <p class="hint">Web-Apps dürfen Apple Health nicht lesen. Deshalb kopiert ein Kurzbefehl die Schritte der letzten 7 Tage, und „Schritte holen“ fügt sie hier ein. Einmal einrichten:</p><ol>
      <li>Öffne die App <b>Kurzbefehle</b>, tippe auf <b>+</b> und nenne den Kurzbefehl genau <b>${STEPS_SHORTCUT_NAME}</b>. Hast du schon einen, benenne ihn so um. Auf den Namen kommt es an.</li>
      <li><b>Health-Messungen suchen</b>: Typ <b>Schritte</b>, Startdatum <b>liegt in den letzten 7 Tagen</b>, Gruppieren nach <b>Tag</b>.</li>
      <li>Aktion <b>Mit jedem wiederholen</b> (im Suchfeld „wiederholen“ eingeben).</li>
      <li>Darin die Aktion <b>Text</b>: Variable <b>Wiederholungsobjekt</b>, antippen, <b>Startdatum</b>, Datumsformat <b>Eigene</b>: <code>yyyy-MM-dd</code>. Dahinter ein <b>_</b> und noch einmal <b>Wiederholungsobjekt</b> mit <b>Wert</b>.</li>
      <li>Nach dem Ende der Wiederholung: <b>Text kombinieren</b> mit <b>Neue Zeile</b>.</li>
      <li><b>In Zwischenablage kopieren</b>. Mehr braucht es nicht, auch kein Symbol auf dem Home-Bildschirm.</li></ol>
      <p class="hint">Danach tippst du hier auf <b>Schritte holen</b>: Der Kurzbefehl läuft kurz, die App kommt zurück, und du tippst auf <b>Einsetzen</b>. Kommt die App nicht von selbst zurück, wechsle einfach zurück. Beim ersten Mal fragt das iPhone, ob der Kurzbefehl Schritte lesen darf.</p>
      <p class="hint">Alle bisherigen Schritte auf einmal: im Kurzbefehl einmal <b>3650</b> statt 7 Tage einstellen, „Schritte holen“ tippen, danach wieder 7.</p>
      <div class="acts"><button class="btn" data-act="stepsPaste">Text selbst einfügen</button></div></details>`;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx } = this;
    switch (action) {
      case 'stepsPaste':
        void openStepsImport(ctx);
        return true;
      case 'stepsAdd':
        ctx.sheets.open(new StepsEntrySheet(ctx, ctx.today()), 'sv');
        return true;
      case 'stepsEdit':
        ctx.sheets.open(new StepsEntrySheet(ctx, data.k ?? ctx.today()));
        return true;
      default:
        return false;
    }
  }
}

/** Reads the clipboard (filled by the Shortcut) and shows what will be imported. */
export async function openStepsImport(ctx: AppContext): Promise<void> {
  const text = await readClipboardText();
  ctx.sheets.open(new StepsImportSheet(ctx, text));
}
