import { addDays, eachDay, labelFull, labelShort } from '../../core/dates';
import { formatNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { bucketize, resolveRange } from '../../domain/ranges';
import { bucketAverage, stepsStats } from '../../domain/steps';
import { readClipboardText } from '../../platform/share';
import { emptyState, rangePicker, statsGrid } from '../components';
import { ICONS } from '../icons';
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
    return html`<header class="top"><h1>Schritte</h1><button class="pill" data-act="stepsPaste">${ICONS.paste}<span>Aus Health</span></button></header>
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
      ${stats.loggedDays.length ? chart : emptyState('Noch keine Schritte in diesem Zeitraum. Hol sie mit „Aus Health“ oder trag sie ein.')}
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
    const link = `webapp://${location.host}${location.pathname}#steps=`;
    return html`<details class="help"><summary>Kurzbefehl: Schritte beim Öffnen holen</summary><ol>
      <li>Öffne die App <b>Kurzbefehle</b> und tippe auf <b>+</b>.</li>
      <li><b>Health-Messungen suchen</b>: Typ <b>Schritte</b>, Startdatum <b>ist heute</b>, Gruppieren nach <b>Tag</b>.</li>
      <li>Aktion <b>Text</b> mit genau diesem Inhalt:<br><code class="wrap">${link}</code><br>Direkt dahinter, ohne Leerzeichen: die Variable <b>Aktuelles Datum</b> (antippen, Format <b>Benutzerdefiniert: yyyy-MM-dd</b>), ein Unterstrich <b>_</b> und die Variable <b>Health-Messungen</b> (antippen, <b>Wert</b> wählen).</li>
      <li><b>URL öffnen</b> mit diesem Text.</li>
      <li>Nenne den Kurzbefehl „Health Tracker“, tippe auf das Info-Symbol und dann auf <b>Zum Home-Bildschirm</b>. Öffne die App ab jetzt über dieses Symbol.</li>
      <li>Beim ersten Start fragt das iPhone, ob der Kurzbefehl Schritte lesen und die Adresse öffnen darf.</li></ol>
      <p class="hint"><b>Das eigentliche App-Symbol nicht löschen</b>, sonst sind deine Daten weg. Leg es zum Beispiel in einen Ordner.</p>
      <p class="hint">Gespeichert wird der Stand beim Öffnen. Öffnest du die App an einem Tag zuletzt um 18 Uhr, fehlen die Schritte danach. Der Link mit <code>webapp://</code> funktioniert erst seit iOS 26. Meldet das iPhone, die Adresse sei ungültig, nimm statt „URL öffnen“ die Aktion <b>In Zwischenablage kopieren</b> und tippe nach dem Öffnen der App auf „Aus Health“.</p></details>`;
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
