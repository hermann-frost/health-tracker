import { addDays, labelRelative, timestampOf } from '../../core/dates';
import { formatFixed, formatLiters, formatNumber, formatSigned } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { average } from '../../core/math';
import { classifyBp, sortedReadings } from '../../domain/bloodPressure';
import { dayTotal, waterOf } from '../../domain/nutrition';
import { sortedWorkouts, totalMinutes, workoutsInWeek } from '../../domain/sport';
import { sortedWeights } from '../../domain/weight';
import { sparkBars, sparkLine } from '../charts/sparklines';
import { ICONS, TAB_ICONS } from '../icons';
import { BP_COLORS, BP_LABELS, WORKOUT_LABELS } from '../labels';
import { macroLine } from '../text';
import type { AppContext, View } from '../types';

/** Overview: one tile per visible area with today's figure and a small trend. */
export class HomeView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const { ctx } = this;
    const today = ctx.today();
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const tiles: SafeHtml[] = [];
    if (ctx.isEnabled('nut')) tiles.push(this.nutritionTile(today, last7));
    if (ctx.isEnabled('steps')) tiles.push(this.stepsTile(today, last7));
    if (ctx.isEnabled('sport')) tiles.push(this.sportTile(today, last7));
    if (ctx.isEnabled('weight')) tiles.push(this.weightTile(today));
    if (ctx.isEnabled('bp')) tiles.push(this.bloodPressureTile(today));
    const now = new Date();
    return html`<header class="top"><div class="brand"><img class="logo" src="./apple-touch-icon.png" alt="" width="44" height="44"><div><h1>Übersicht</h1><p class="sub">${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div><button class="icon" data-act="go" data-v="settings" aria-label="Einstellungen">${ICONS.gear}</button></header>
      ${ctx.env.standalone ? '' : html`<p class="note">Noch im Browser geöffnet. Füge die App über Teilen → „Zum Home-Bildschirm“ hinzu, damit sie offline läuft und deine Daten sicher bleiben.</p>`}
      ${ctx.isEnabled('steps') ? html`<button class="btn wide fetch" data-act="stepsFetch">${TAB_ICONS.steps}Schritte holen</button>` : ''}
      <div class="tiles${tiles.length % 2 ? ' odd' : ''}">${tiles.length ? tiles : html`<p class="hint">Alle Bereiche sind ausgeblendet. Schalte sie in den Einstellungen wieder ein.</p>`}</div>`;
  }

  private tile(
    view: string,
    color: string,
    title: string,
    value: SafeHtml | string,
    sub: SafeHtml | string,
    graphic: SafeHtml | string,
    bodyTab?: string,
  ): SafeHtml {
    return html`<button class="tile" data-act="go" data-v="${view}"${bodyTab ? html` data-b="${bodyTab}"` : ''}><h3><i style="background:var(--${color})"></i>${title}</h3><div class="tv">${value}</div><div class="ts">${sub}</div>${graphic}</button>`;
  }

  private nutritionTile(today: string, last7: string[]): SafeHtml {
    const { data } = this.ctx.store;
    const total = dayTotal(data.days[today]);
    const rest = this.ctx.goal('k') - total.k;
    return this.tile(
      'nut',
      'p',
      'Ernährung',
      html`${formatNumber(total.k)}<small> kcal</small>`,
      `${rest >= 0 ? `${formatNumber(rest)} übrig` : `${formatNumber(-rest)} über Ziel`} · ${macroLine(total)} · Wasser ${formatLiters(waterOf(data.days[today]))} l`,
      sparkBars(
        last7.map((d) => dayTotal(data.days[d]).k),
        'var(--ink)',
        this.ctx.goal('k'),
      ),
    );
  }

  private stepsTile(today: string, last7: string[]): SafeHtml {
    const steps = this.ctx.store.data.steps;
    const values = last7.map((d) => Number(steps[d]) || 0);
    const logged = values.filter((v) => v > 0);
    return this.tile(
      'steps',
      'stp',
      'Schritte',
      steps[today] != null ? formatNumber(steps[today]) : '–',
      logged.length ? `Ø 7 Tage: ${formatNumber(average(logged))}` : 'Noch nichts übernommen',
      sparkBars(values, 'var(--stp)', this.ctx.goal('steps')),
    );
  }

  private sportTile(today: string, last7: string[]): SafeHtml {
    const all = sortedWorkouts(this.ctx.store.data.workouts);
    const week = workoutsInWeek(all, today);
    const last = all[all.length - 1];
    return this.tile(
      'sport',
      'spo',
      'Sport',
      html`${formatNumber(totalMinutes(week))}<small> min</small>`,
      `${last ? `${WORKOUT_LABELS[last.type] ?? 'Sport'} · ${labelRelative(last.date, today)}` : 'Noch keine Einheit'} · ${week.length} diese Woche`,
      sparkBars(
        last7.map((d) => totalMinutes(all.filter((w) => w.date === d))),
        'var(--spo)',
      ),
    );
  }

  private weightTile(today: string): SafeHtml {
    const all = sortedWeights(this.ctx.store.data.weights);
    const last = all[all.length - 1];
    const since = timestampOf(addDays(today, -30));
    const recent = all.filter((w) => w.t >= since);
    const change = recent.length > 1 ? recent[recent.length - 1]!.kg - recent[0]!.kg : null;
    return this.tile(
      'body',
      'kg',
      'Gewicht',
      last ? html`${formatFixed(last.kg, 1)}<small> kg</small>` : '–',
      last
        ? change !== null
          ? `${formatSigned(change)} kg in 30 Tagen`
          : labelRelative(last.date, today)
        : 'Noch nicht gewogen',
      recent.length > 1
        ? sparkLine(
            [{ points: recent.map((w) => ({ t: w.t, v: w.kg })), color: 'var(--kg)' }],
            since,
            Date.now(),
          )
        : '',
      'weight',
    );
  }

  private bloodPressureTile(today: string): SafeHtml {
    const all = sortedReadings(this.ctx.store.data.bp);
    const last = all[all.length - 1];
    const since = timestampOf(addDays(today, -30));
    const recent = all.filter((r) => r.t >= since);
    const cls = last ? classifyBp(last.sys, last.dia) : null;
    return this.tile(
      'body',
      'bp',
      'Blutdruck',
      last ? `${last.sys}/${last.dia}` : '–',
      last && cls
        ? html`${labelRelative(last.date, today)} ${last.time} · <span style="color:${BP_COLORS[cls]}">${BP_LABELS[cls]}</span>`
        : 'Noch keine Messung',
      recent.length > 1
        ? sparkLine(
            [
              { points: recent.map((r) => ({ t: r.t, v: r.sys })), color: 'var(--bp)' },
              { points: recent.map((r) => ({ t: r.t, v: r.dia })), color: 'var(--bp2)' },
            ],
            since,
            Date.now(),
          )
        : '',
      'bp',
    );
  }
}
