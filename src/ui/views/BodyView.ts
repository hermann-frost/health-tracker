import { labelFull, labelRelative, labelShort, timestampOf } from '../../core/dates';
import { formatFixed, formatNumber, formatSigned } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import {
  averageReading,
  classifyBp,
  countHigh,
  HOME_LIMIT,
  sortedReadings,
  splitByDaytime,
  type TimedBp,
} from '../../domain/bloodPressure';
import { resolveRange } from '../../domain/ranges';
import {
  bmi,
  bmiCategory,
  measurementBefore,
  sortedWeights,
  trailingAverage,
  weightStats,
} from '../../domain/weight';
import { shareText } from '../../platform/share';
import { emptyState, rangePicker, statsGrid } from '../components';
import { ICONS } from '../icons';
import { BMI_LABELS, BP_COLORS, BP_LABELS } from '../labels';
import { BloodPressureSheet } from '../sheets/BloodPressureSheet';
import { TextSheet } from '../sheets/TextSheet';
import { WeightSheet } from '../sheets/WeightSheet';
import type { ActionData, AppContext, BodyTab, View } from '../types';

/** Body measurements: weight (trend, BMI, goal) and blood pressure (averages, list for the doctor). */
export class BodyView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const { ctx } = this;
    const both = ctx.isEnabled('weight') && ctx.isEnabled('bp');
    if (!ctx.isEnabled(ctx.state.bodyTab)) ctx.state.bodyTab = ctx.isEnabled('weight') ? 'weight' : 'bp';
    const tab = ctx.state.bodyTab;
    const tabs = both
      ? html`<div class="subnav"><button class="${tab === 'weight' ? 'on' : ''}" data-act="btab" data-v="weight">Gewicht</button><button class="${tab === 'bp' ? 'on' : ''}" data-act="btab" data-v="bp">Blutdruck</button></div>`
      : '';
    return html`<header class="top"><h1>Körper</h1></header>${tabs}${tab === 'weight' ? this.renderWeight() : this.renderBloodPressure()}`;
  }

  private renderWeight(): SafeHtml {
    const { ctx } = this;
    const today = ctx.today();
    const all = sortedWeights(ctx.store.data.weights);
    const state = ctx.state.ranges.weight;
    const range = resolveRange(
      state,
      today,
      all.map((w) => w.date),
    );
    const t0 = timestampOf(range.from, '00:00');
    const t1 = timestampOf(range.to, '23:59');
    const shown = all.filter((w) => w.t >= t0 && w.t <= t1);
    const last = all[all.length - 1];
    const target = ctx.goal('wGoal');
    const height = ctx.goal('height');
    const bmiValue = last ? bmi(last.kg, height) : 0;
    const weekAgo = last ? measurementBefore(all, last, 6) : null;
    const stats = weightStats(shown);
    const trend = shown.map((w) => ({ t: w.t, v: trailingAverage(all, w.t) }));
    const chart = ctx.charts.embed('weight', {
      kind: 'line',
      title: 'Gewicht',
      items: shown.map((w) => ({ t: w.t, values: { kg: w.kg } })),
      series: [{ key: 'kg', color: 'var(--kg)', line: false, radius: 3.5, opacity: 0.55 }],
      trend,
      trendColor: 'var(--kg)',
      refs: target ? [{ value: target, label: `Ziel ${formatFixed(target, 1)}` }] : [],
      t0,
      t1,
      formatY: (v) => formatNumber(v, 1),
      readout: (i) =>
        i === null
          ? html`Punkte: Messungen · Linie: 7-Tage-Schnitt · tippe für Details`
          : html`<b>${labelShort(shown[i]!.date)}${shown[i]!.time ? ` ${shown[i]!.time}` : ''}</b> · ${formatFixed(shown[i]!.kg, 1)} kg · Schnitt ${formatFixed(trend[i]!.v, 1)} kg`,
    });
    const facts: Array<SafeHtml | string> = [];
    if (last && weekAgo)
      facts.push(html`<span>Zur Vorwoche <b>${formatSigned(last.kg - weekAgo.kg)} kg</b></span>`);
    if (bmiValue)
      facts.push(
        html`<span>BMI <b>${formatFixed(bmiValue, 1)}</b> · ${BMI_LABELS[bmiCategory(bmiValue)]}</span>`,
      );
    if (target && last)
      facts.push(
        html`<span>Ziel ${formatFixed(target, 1)} kg · <b>${Math.abs(last.kg - target) < 0.05 ? 'erreicht' : `noch ${formatFixed(Math.abs(last.kg - target), 1)} kg`}</b></span>`,
      );
    if (!bmiValue) facts.push(html`<span>Größe in den Einstellungen eintragen für den BMI</span>`);
    const list = [...shown].reverse().slice(0, 150);
    return html`<div class="card"><div class="cardrow"><div><div class="lbl">Zuletzt · ${last ? labelRelative(last.date, today) : '–'}</div><div class="big">${last ? formatFixed(last.kg, 1) : '–'}<small> kg</small></div></div><button class="pill kg" data-act="wAdd">${ICONS.plus}<span>Wiegen</span></button></div><div class="chipline">${facts}</div></div>
      ${rangePicker('weight', state, range, today)}
      ${statsGrid([
        {
          label: 'Veränderung',
          value: stats.change !== null ? `${formatSigned(stats.change)} kg` : '–',
          note: stats.perWeek !== null ? `${formatSigned(stats.perWeek, 2)} kg/Woche` : '',
        },
        { label: 'Niedrigster', value: stats.min !== null ? `${formatFixed(stats.min, 1)} kg` : '–' },
        { label: 'Höchster', value: stats.max !== null ? `${formatFixed(stats.max, 1)} kg` : '–' },
        { label: 'Messungen', value: String(stats.count) },
      ])}
      ${shown.length ? chart : emptyState('Keine Messungen in diesem Zeitraum.')}
      ${
        list.length
          ? html`<h2 class="sec">Messungen</h2><ul class="list">${list.map((w, i) => {
              const older = list[i + 1];
              const parts = [w.time, older ? `${formatSigned(w.kg - older.kg)} kg` : '', w.note]
                .filter(Boolean)
                .join(' · ');
              return html`<li><button class="row" data-act="wEdit" data-id="${w.id}"><span class="rn">${labelFull(w.date)}</span><span class="rs">${parts}</span><span class="rk">${formatFixed(w.kg, 1)}<small> kg</small></span></button></li>`;
            })}</ul>`
          : ''
      }`;
  }

  private renderBloodPressure(): SafeHtml {
    const { ctx } = this;
    const today = ctx.today();
    const all = sortedReadings(ctx.store.data.bp);
    const state = ctx.state.ranges.bp;
    const range = resolveRange(
      state,
      today,
      all.map((r) => r.date),
    );
    const t0 = timestampOf(range.from, '00:00');
    const t1 = timestampOf(range.to, '23:59');
    const shown = all.filter((r) => r.t >= t0 && r.t <= t1);
    const last = all[all.length - 1];
    const showPulse = ctx.state.showPulse;
    const { morning, evening } = splitByDaytime(shown);
    const avgText = (list: readonly TimedBp[]) => {
      const a = averageReading(list);
      return a ? `${formatNumber(a.sys)}/${formatNumber(a.dia)}` : '–';
    };
    const overall = averageReading(shown);
    const series = [
      { key: 'sys', color: 'var(--bp)', width: 2.2 },
      { key: 'dia', color: 'var(--bp2)', width: 2.2 },
      ...(showPulse ? [{ key: 'pulse', color: 'var(--mute)', width: 1.5, opacity: 0.8 }] : []),
    ];
    const chart = ctx.charts.embed('bp', {
      kind: 'line',
      title: 'Blutdruck',
      items: shown.map((r) => ({
        t: r.t,
        values: { sys: r.sys, dia: r.dia, pulse: showPulse ? r.pulse : null },
      })),
      series,
      refs: [
        { value: HOME_LIMIT.sys, label: String(HOME_LIMIT.sys) },
        { value: HOME_LIMIT.dia, label: String(HOME_LIMIT.dia) },
      ],
      t0,
      t1,
      marginLeft: 40,
      height: 250,
      legend: [
        ['var(--bp)', 'systolisch'],
        ['var(--bp2)', 'diastolisch'],
        ...(showPulse ? ([['var(--mute)', 'Puls']] as const) : []),
      ],
      readout: (i) => {
        if (i === null) return html`Gestrichelt: Richtwert Selbstmessung 135/85 · tippe für Details`;
        const r = shown[i]!;
        const cls = classifyBp(r.sys, r.dia);
        return html`<b>${labelShort(r.date)}${r.time ? ` ${r.time}` : ''}</b> · <b>${r.sys}/${r.dia}</b> mmHg${r.pulse ? ` · Puls ${r.pulse}` : ''} · <span style="color:${BP_COLORS[cls]}">${BP_LABELS[cls]}</span>`;
      },
    });
    const lastClass = last ? classifyBp(last.sys, last.dia) : null;
    return html`<div class="card"><div class="cardrow"><div><div class="lbl">Zuletzt · ${last ? `${labelRelative(last.date, today)}${last.time ? ` ${last.time}` : ''}` : '–'}</div><div class="big">${last ? `${last.sys}/${last.dia}` : '–'}<small> mmHg</small></div></div><button class="pill bp" data-act="bpAdd">${ICONS.plus}<span>Messen</span></button></div>${
      last && lastClass
        ? html`<div class="chipline"><span class="tag"><i style="background:${BP_COLORS[lastClass]}"></i>${BP_LABELS[lastClass]}</span>${last.pulse ? html`<span>Puls <b>${last.pulse}</b></span>` : ''}</div>`
        : ''
    }</div>
      ${rangePicker('bp', state, range, today)}
      ${statsGrid([
        {
          label: 'Durchschnitt',
          value: avgText(shown),
          note: overall?.pulse ? `Puls ${formatNumber(overall.pulse)}` : 'mmHg',
        },
        { label: 'Morgens Ø', value: avgText(morning), note: 'vor 12 Uhr' },
        { label: 'Abends Ø', value: avgText(evening), note: 'ab 12 Uhr' },
        { label: 'Ab 135/85', value: `${countHigh(shown)} / ${shown.length}`, note: 'Messungen' },
      ])}
      ${
        shown.length
          ? html`<div class="acts" style="margin-top:0"><button class="chip${showPulse ? ' on' : ''}" data-act="pulse">Puls zeigen</button><button class="chip" data-act="bpShare">${ICONS.share} Liste teilen</button></div>${chart}`
          : emptyState('Keine Messungen in diesem Zeitraum.')
      }
      ${
        shown.length
          ? html`<h2 class="sec">Messungen</h2><ul class="list">${[...shown]
              .reverse()
              .slice(0, 200)
              .map((r) => {
                const cls = classifyBp(r.sys, r.dia);
                const parts = [
                  r.time,
                  r.pulse ? `Puls ${r.pulse}` : '',
                  r.arm ? (r.arm === 'l' ? 'links' : 'rechts') : '',
                  r.note,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return html`<li><button class="row" data-act="bpEdit" data-id="${r.id}"><span class="rn"><i class="td8" style="background:${BP_COLORS[cls]}"></i>${labelFull(r.date)}</span><span class="rs">${parts}</span><span class="rk">${r.sys}/${r.dia}</span></button></li>`;
              })}</ul>`
          : ''
      }
      <p class="hint">Für Messungen zu Hause gilt als Richtwert: unter 135/85 mmHg. Die App stellt keine Diagnose. Besprich deine Werte mit deiner Ärztin oder deinem Arzt.</p>`;
  }

  /** Plain-text list of the readings in the selected range, e.g. for the doctor. */
  private protocol(): string {
    const today = this.ctx.today();
    const all = sortedReadings(this.ctx.store.data.bp);
    const range = resolveRange(
      this.ctx.state.ranges.bp,
      today,
      all.map((r) => r.date),
    );
    const t0 = timestampOf(range.from, '00:00');
    const t1 = timestampOf(range.to, '23:59');
    const list = all.filter((r) => r.t >= t0 && r.t <= t1);
    const avg = averageReading(list);
    const header = `Blutdruck-Protokoll ${labelFull(range.from)} bis ${labelFull(range.to)}`;
    const summary = avg
      ? `Durchschnitt: ${Math.round(avg.sys)}/${Math.round(avg.dia)} mmHg${avg.pulse ? `, Puls ${Math.round(avg.pulse)}` : ''} (${list.length} Messungen)`
      : 'Keine Messungen';
    const lines = list.map((r) =>
      [
        `${labelFull(r.date)}${r.time ? ` ${r.time}` : ''}`,
        `${r.sys}/${r.dia} mmHg`,
        r.pulse ? `Puls ${r.pulse}` : '',
        r.arm ? (r.arm === 'l' ? 'links' : 'rechts') : '',
        r.note,
      ]
        .filter(Boolean)
        .join('  '),
    );
    return [header, summary, '', ...lines].join('\n');
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx } = this;
    switch (action) {
      case 'btab':
        ctx.state.bodyTab = data.v as BodyTab;
        ctx.render();
        return true;
      case 'pulse':
        ctx.state.showPulse = !ctx.state.showPulse;
        ctx.render();
        return true;
      case 'wAdd':
        ctx.sheets.open(WeightSheet.create(ctx), 'kg-v');
        return true;
      case 'wEdit': {
        const sheet = WeightSheet.edit(ctx, data.id ?? '');
        if (sheet) ctx.sheets.open(sheet);
        return true;
      }
      case 'bpAdd':
        ctx.sheets.open(BloodPressureSheet.create(ctx), 'bp-sys');
        return true;
      case 'bpEdit': {
        const sheet = BloodPressureSheet.edit(ctx, data.id ?? '');
        if (sheet) ctx.sheets.open(sheet);
        return true;
      }
      case 'bpShare': {
        const text = this.protocol();
        void shareText('Blutdruck-Protokoll', text).then((result) => {
          if (result === 'copied') ctx.toast('In die Zwischenablage kopiert');
          else if (result === 'failed') ctx.sheets.open(new TextSheet('Blutdruck-Protokoll', text));
        });
        return true;
      }
      default:
        return false;
    }
  }
}
