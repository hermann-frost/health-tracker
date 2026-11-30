import { currentTime } from '../../core/dates';
import { parseNumber, toInputValue } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import {
  type Intensity,
  paceOf,
  SELECTABLE_WORKOUT_TYPES,
  sortedWorkouts,
  type Workout,
  type WorkoutType,
  workoutTypeInfo,
} from '../../domain/sport';
import { deleteButton, sheetHeader } from '../components';
import { INTENSITY_LABELS, WORKOUT_LABELS } from '../labels';
import { paceLabel, paceText } from '../text';
import type { ActionData, AppContext, Sheet } from '../types';

interface WorkoutDraft {
  type: WorkoutType;
  date: string;
  time: string;
  dur: string;
  dist: string;
  kcal: string;
  int: Intensity;
  note: string;
}

/** Adds or edits a sport session. */
export class WorkoutSheet implements Sheet {
  private confirmDelete = false;

  private constructor(
    private readonly ctx: AppContext,
    private readonly id: string | null,
    private readonly draft: WorkoutDraft,
  ) {}

  static create(ctx: AppContext): WorkoutSheet {
    const last = sortedWorkouts(ctx.store.data.workouts).pop();
    const type = last && SELECTABLE_WORKOUT_TYPES.includes(last.type) ? last.type : 'run';
    return new WorkoutSheet(ctx, null, {
      type,
      date: ctx.today(),
      time: currentTime(),
      dur: '',
      dist: '',
      kcal: '',
      int: 'm',
      note: '',
    });
  }

  static edit(ctx: AppContext, id: string): WorkoutSheet | null {
    const w = ctx.store.data.workouts[id];
    if (!w) return null;
    return new WorkoutSheet(ctx, id, {
      type: w.type,
      date: w.date,
      time: w.time,
      dur: toInputValue(w.dur),
      dist: w.dist === '' ? '' : toInputValue(w.dist),
      kcal: w.kcal === '' ? '' : toInputValue(w.kcal),
      int: w.int,
      note: w.note,
    });
  }

  render(): SafeHtml {
    const d = this.draft;
    const hasDistance = workoutTypeInfo(d.type).hasDistance;
    // Older entries may use a type that is no longer offered; keep it visible while editing.
    const choices = SELECTABLE_WORKOUT_TYPES.includes(d.type)
      ? SELECTABLE_WORKOUT_TYPES
      : [...SELECTABLE_WORKOUT_TYPES, d.type];
    const kcalField = html`<label class="f">Kalorien (optional)<span class="iu"><input id="wo-kcal" inputmode="numeric" value="${d.kcal}" placeholder="0"><em>kcal</em></span></label>`;
    return html`${sheetHeader(this.id ? 'Einheit bearbeiten' : 'Neue Einheit')}
      <div class="chips">${choices.map(
        (t) =>
          html`<button class="chip${d.type === t ? ' on' : ''}" data-act="woType" data-v="${t}"><i style="background:${workoutTypeInfo(t).color}"></i>${WORKOUT_LABELS[t]}</button>`,
      )}</div>
      <div class="grid2"><label class="f">Datum<input type="date" id="wo-date" value="${d.date}" max="${this.ctx.today()}"></label><label class="f">Uhrzeit<input type="time" id="wo-time" value="${d.time}"></label></div>
      <label class="f" for="wo-dur">Dauer</label><div class="amtrow"><span class="iu big"><input id="wo-dur" inputmode="numeric" value="${d.dur}" placeholder="0"><em>min</em></span></div>
      ${
        hasDistance
          ? html`<div class="grid2"><label class="f">Distanz<span class="iu"><input id="wo-dist" inputmode="decimal" value="${d.dist}" placeholder="0"><em>km</em></span></label>${kcalField}</div><p class="calc" id="wo-pace">${this.paceHint()}</p>`
          : kcalField
      }
      <div class="f">Intensität</div><div class="seg">${INTENSITY_LABELS.map(
        ([key, label]) =>
          html`<button data-act="woInt" data-v="${key}" class="${d.int === key ? 'on' : ''}">${label}</button>`,
      )}</div>
      <label class="f" for="wo-note">Notiz (optional)</label><input id="wo-note" value="${d.note}" placeholder="z. B. Intervalle, Beine, Strecke" autocomplete="off">
      <div class="acts end">${this.id ? deleteButton('delWo', this.confirmDelete) : ''}<button class="btn pri" data-act="saveWo">Speichern</button></div>`;
  }

  private paceHint(): SafeHtml {
    const pace = paceOf({
      type: this.draft.type,
      dur: parseNumber(this.draft.dur),
      dist: parseNumber(this.draft.dist),
    });
    return pace
      ? html`${paceLabel(pace)}: <b>${paceText(pace)}</b>`
      : html`Mit Distanz und Dauer rechne ich dein Tempo aus.`;
  }

  private readInputs(): void {
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
    const d = this.draft;
    d.date = value('wo-date') ?? d.date;
    d.time = value('wo-time') ?? d.time;
    d.dur = value('wo-dur') ?? d.dur;
    d.dist = value('wo-dist') ?? d.dist;
    d.kcal = value('wo-kcal') ?? d.kcal;
    d.note = value('wo-note') ?? d.note;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx, draft } = this;
    switch (action) {
      case 'woType':
        this.readInputs();
        draft.type = data.v as WorkoutType;
        ctx.sheets.redraw();
        return true;
      case 'woInt':
        this.readInputs();
        draft.int = draft.int === data.v ? '' : (data.v as Intensity);
        ctx.sheets.redraw();
        return true;
      case 'saveWo':
        this.save();
        return true;
      case 'delWo':
        this.remove();
        return true;
      default:
        return false;
    }
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id !== 'wo-dur' && element.id !== 'wo-dist') return false;
    this.readInputs();
    const hint = document.getElementById('wo-pace');
    if (hint) hint.innerHTML = this.paceHint().value;
    return true;
  }

  private save(): void {
    this.readInputs();
    const { ctx, draft } = this;
    const duration = parseNumber(draft.dur);
    if (!(duration > 0)) {
      ctx.toast('Bitte die Dauer eingeben');
      return;
    }
    if (!draft.date || draft.date > ctx.today()) {
      ctx.toast('Bitte ein gültiges Datum wählen');
      return;
    }
    const distance = parseNumber(draft.dist);
    const calories = parseNumber(draft.kcal);
    const workout: Workout = {
      type: draft.type,
      date: draft.date,
      time: draft.time,
      dur: duration,
      dist: workoutTypeInfo(draft.type).hasDistance && distance > 0 ? distance : '',
      kcal: calories > 0 ? calories : '',
      int: draft.int,
      note: draft.note.trim().slice(0, 200),
    };
    ctx.store.put('workouts', this.id ?? newId('w'), workout);
    ctx.sheets.close();
    if (ctx.state.view !== 'home') ctx.state.view = 'sport';
    ctx.render();
    ctx.toast('Einheit gespeichert');
  }

  private remove(): void {
    const { ctx } = this;
    if (!this.confirmDelete) {
      this.readInputs();
      this.confirmDelete = true;
      ctx.sheets.redraw();
      return;
    }
    if (!this.id) return;
    const id = this.id;
    const removed = ctx.store.data.workouts[id]!;
    ctx.store.remove('workouts', id);
    ctx.sheets.close();
    ctx.render();
    ctx.toast('Einheit gelöscht', () => {
      ctx.store.put('workouts', id, removed);
      ctx.render();
    });
  }
}
