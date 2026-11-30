import { labelShort, timestampOf } from '../../core/dates';
import { formatDuration, formatFixed, formatNumber, formatPace } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { bucketize, resolveRange } from '../../domain/ranges';
import {
  paceOf,
  sortedWorkouts,
  totalCalories,
  totalDistance,
  totalMinutes,
  type TimedWorkout,
  WORKOUT_TYPES,
  type WorkoutType,
  workoutsInWeek,
  workoutTypeInfo,
} from '../../domain/sport';
import { emptyState, rangePicker, statsGrid } from '../components';
import { ICONS } from '../icons';
import { INTENSITY_LABELS, WORKOUT_LABELS } from '../labels';
import { WorkoutSheet } from '../sheets/WorkoutSheet';
import { paceLabel, paceText } from '../text';
import type { ActionData, AppContext, View } from '../types';

/** Sport sessions: weekly goal, statistics, minutes per period and pace trend. */
export class SportView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const { ctx } = this;
    const today = ctx.today();
    const all = sortedWorkouts(ctx.store.data.workouts);
    const state = ctx.state.ranges.sport;
    const range = resolveRange(
      state,
      today,
      all.map((w) => w.date),
    );
    const { unit, buckets } = bucketize(range.from, range.to);
    const inRange = all.filter((w) => w.date >= range.from && w.date <= range.to);
    const filter = ctx.state.sportFilter;
    const shown = filter === 'all' ? inRange : inRange.filter((w) => w.type === filter);
    const week = workoutsInWeek(all, today);
    const weekMinutes = totalMinutes(week);
    const weekDistance = totalDistance(week);
    const goal = ctx.goal('sportMin');

    const types = WORKOUT_TYPES.filter((t) => shown.some((w) => w.type === t.id));
    const stacks = types.map((t) => ({
      color: t.color,
      values: buckets.map((b) =>
        totalMinutes(shown.filter((w) => w.type === t.id && b.days.includes(w.date))),
      ),
    }));
    const totals = buckets.map((_, i) => stacks.reduce((a, s) => a + (s.values[i] ?? 0), 0));
    const period = unit === 'day' ? 'Tag' : unit === 'week' ? 'Woche' : 'Monat';
    const chart = ctx.charts.embed('sport', {
      kind: 'bars',
      title: 'Sport in Minuten',
      labels: buckets.map((b) => b.label),
      stacks,
      goal: unit === 'week' ? goal : 0,
      legend: types.map((t) => [t.color, WORKOUT_LABELS[t.id]] as const),
      readout: (i) =>
        i === null
          ? html`Minuten pro ${period} · tippe auf einen Balken`
          : html`<b>${buckets[i]!.longLabel}</b> · ${
              totals[i]! > 0
                ? `${formatDuration(totals[i]!)} · ${stacks
                    .map((s, j) => [s.values[i] ?? 0, types[j]!] as const)
                    .filter(([v]) => v > 0)
                    .map(([v, t]) => `${WORKOUT_LABELS[t.id]} ${formatNumber(v)}`)
                    .join(', ')}`
                : 'kein Sport'
            }`,
    });

    const filterChips = html`<div class="ranges" style="margin-top:12px"><button class="${filter === 'all' ? 'on' : ''}" data-act="wf" data-v="all">Alle</button>${WORKOUT_TYPES.filter(
      (t) => inRange.some((w) => w.type === t.id) || filter === t.id,
    ).map(
      (t) =>
        html`<button class="${filter === t.id ? 'on' : ''}" data-act="wf" data-v="${t.id}">${WORKOUT_LABELS[t.id]}</button>`,
    )}</div>`;

    const distance = totalDistance(shown);
    const calories = totalCalories(shown);
    return html`<header class="top"><h1>Sport</h1><button class="pill" data-act="woAdd">${ICONS.plus}<span>Einheit</span></button></header>
      <div class="card"><div class="lbl">Diese Woche</div><div class="big">${formatNumber(weekMinutes)}<small> / ${formatNumber(goal)} min</small></div><div class="prog"><span style="width:${Math.min(100, (weekMinutes / goal) * 100).toFixed(1)}%;background:var(--spo)"></span></div><div class="chipline"><span><b>${week.length}</b> ${week.length === 1 ? 'Einheit' : 'Einheiten'}</span>${weekDistance ? html`<span><b>${formatFixed(weekDistance, 1)}</b> km</span>` : ''}<span>${weekMinutes >= goal ? 'Wochenziel geschafft' : html`noch <b>${formatNumber(goal - weekMinutes)}</b> min`}</span></div></div>
      ${rangePicker('sport', state, range, today)}${filterChips}
      ${statsGrid([
        { label: 'Einheiten', value: String(shown.length) },
        { label: 'Zeit', value: formatDuration(totalMinutes(shown)) },
        { label: 'Distanz', value: distance ? `${formatFixed(distance, 1)} km` : '–' },
        { label: 'Kalorien', value: calories ? `${formatNumber(calories)} kcal` : '–' },
      ])}
      ${shown.length ? chart : emptyState('Keine Einheiten in diesem Zeitraum.')}
      ${filter !== 'all' ? this.paceChart(filter, shown, range.from, range.to) : ''}
      ${
        shown.length
          ? html`<h2 class="sec">Einheiten</h2><ul class="list">${[...shown]
              .reverse()
              .slice(0, 120)
              .map((w) => this.row(w))}</ul>`
          : ''
      }
      <p class="hint">Die WHO empfiehlt Erwachsenen 150 bis 300 Minuten moderate Bewegung pro Woche. Dein Wochenziel änderst du in den Einstellungen.</p>`;
  }

  private paceChart(
    type: WorkoutType,
    list: readonly TimedWorkout[],
    from: string,
    to: string,
  ): SafeHtml | '' {
    if (!workoutTypeInfo(type).hasDistance) return '';
    const withPace = list.map((w) => ({ w, pace: paceOf(w) })).filter((x) => x.pace !== null);
    if (withPace.length < 2) return '';
    const first = withPace[0]!.pace!;
    const isSpeed = first.kind === 'speed';
    const unitLabel = isSpeed ? '(km/h)' : first.kind === 'swimPace' ? '(min/100 m)' : '(min/km)';
    return html`<h2 class="sec">${paceLabel(first)} ${unitLabel}</h2>${this.ctx.charts.embed('pace', {
      kind: 'line',
      title: paceLabel(first),
      items: withPace.map(({ w, pace }) => ({ t: w.t, values: { v: pace!.value } })),
      series: [{ key: 'v', color: workoutTypeInfo(type).color }],
      t0: timestampOf(from, '00:00'),
      t1: timestampOf(to, '23:59'),
      formatY: isSpeed ? (v) => formatNumber(v) : formatPace,
      marginLeft: 46,
      height: 190,
      readout: (i) => {
        if (i === null)
          return html`${isSpeed ? 'Höher ist schneller' : 'Niedriger ist schneller'} · tippe auf einen Punkt`;
        const { w, pace } = withPace[i]!;
        return html`<b>${labelShort(w.date)}</b> · ${formatFixed(Number(w.dist), 2)} km in ${formatDuration(w.dur)} · <b>${paceText(pace!)}</b>`;
      },
    })}`;
  }

  private row(w: TimedWorkout): SafeHtml {
    const info = workoutTypeInfo(w.type);
    const pace = paceOf(w);
    const intensity = INTENSITY_LABELS.find(([k]) => k === w.int)?.[1];
    return html`<li><button class="row" data-act="woEdit" data-id="${w.id}"><span class="rn"><i class="td8" style="background:${info.color}"></i>${WORKOUT_LABELS[w.type] ?? WORKOUT_LABELS.other}</span><span class="rs"><span class="nw">${labelShort(w.date)}${w.time ? ` ${w.time}` : ''}</span>${Number(w.dist) ? html` · <span class="nw">${formatFixed(Number(w.dist), 2)} km</span>` : ''}${pace ? html` · <span class="nw">${paceText(pace)}</span>` : ''}${intensity ? ` · ${intensity}` : ''}${w.note ? ` · ${w.note}` : ''}</span><span class="rk">${formatDuration(w.dur)}</span></button></li>`;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx } = this;
    switch (action) {
      case 'wf':
        ctx.state.sportFilter = (data.v ?? 'all') as WorkoutType | 'all';
        ctx.render();
        return true;
      case 'woAdd':
        ctx.sheets.open(WorkoutSheet.create(ctx));
        return true;
      case 'woEdit': {
        const sheet = WorkoutSheet.edit(ctx, data.id ?? '');
        if (sheet) ctx.sheets.open(sheet);
        return true;
      }
      default:
        return false;
    }
  }
}
