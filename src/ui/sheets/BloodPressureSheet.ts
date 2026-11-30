import { currentTime } from '../../core/dates';
import { parseNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { newId } from '../../core/ids';
import { type BpReading, normalizePulse, validateBp } from '../../domain/bloodPressure';
import { deleteButton, sheetHeader } from '../components';
import type { ActionData, AppContext, Sheet } from '../types';

interface BpDraft {
  date: string;
  time: string;
  sys: string;
  dia: string;
  pulse: string;
  arm: BpReading['arm'];
  note: string;
}

export class BloodPressureSheet implements Sheet {
  private confirmDelete = false;

  private constructor(
    private readonly ctx: AppContext,
    private readonly id: string | null,
    private readonly draft: BpDraft,
  ) {}

  static create(ctx: AppContext): BloodPressureSheet {
    return new BloodPressureSheet(ctx, null, {
      date: ctx.today(),
      time: currentTime(),
      sys: '',
      dia: '',
      pulse: '',
      arm: '',
      note: '',
    });
  }

  static edit(ctx: AppContext, id: string): BloodPressureSheet | null {
    const r = ctx.store.data.bp[id];
    return r
      ? new BloodPressureSheet(ctx, id, {
          date: r.date,
          time: r.time,
          sys: String(r.sys),
          dia: String(r.dia),
          pulse: r.pulse === '' ? '' : String(r.pulse),
          arm: r.arm,
          note: r.note,
        })
      : null;
  }

  render(): SafeHtml {
    const d = this.draft;
    return html`${sheetHeader(this.id ? 'Messung bearbeiten' : 'Blutdruck eintragen')}<div class="grid2"><label class="f">Datum<input type="date" id="bp-date" value="${d.date}" max="${this.ctx.today()}"></label><label class="f">Uhrzeit<input type="time" id="bp-time" value="${d.time}"></label></div>
      <div class="grid3"><label class="f">Systolisch<input id="bp-sys" inputmode="numeric" value="${d.sys}" placeholder="120"></label><label class="f">Diastolisch<input id="bp-dia" inputmode="numeric" value="${d.dia}" placeholder="80"></label><label class="f">Puls<input id="bp-pulse" inputmode="numeric" value="${d.pulse}" placeholder="–"></label></div>
      <div class="f">Arm (optional)</div><div class="seg"><button data-act="bpArm" data-v="l" class="${d.arm === 'l' ? 'on' : ''}">links</button><button data-act="bpArm" data-v="r" class="${d.arm === 'r' ? 'on' : ''}">rechts</button></div>
      <label class="f" for="bp-note">Notiz (optional)</label><input id="bp-note" value="${d.note}" placeholder="z. B. nach dem Aufstehen" autocomplete="off">
      <div class="acts end">${this.id ? deleteButton('delBp', this.confirmDelete) : ''}<button class="btn pri" data-act="saveBp">Speichern</button></div>`;
  }

  private readInputs(): void {
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
    const d = this.draft;
    d.date = value('bp-date') ?? d.date;
    d.time = value('bp-time') ?? d.time;
    d.sys = value('bp-sys') ?? d.sys;
    d.dia = value('bp-dia') ?? d.dia;
    d.pulse = value('bp-pulse') ?? d.pulse;
    d.note = value('bp-note') ?? d.note;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx, draft } = this;
    switch (action) {
      case 'bpArm':
        this.readInputs();
        draft.arm = draft.arm === data.v ? '' : (data.v as BpReading['arm']);
        ctx.sheets.redraw();
        return true;
      case 'saveBp': {
        this.readInputs();
        const sys = Math.round(parseNumber(draft.sys));
        const dia = Math.round(parseNumber(draft.dia));
        const validation = validateBp(sys, dia);
        if (validation === 'outOfRange') {
          ctx.toast('Bitte gültige Werte eingeben, z. B. 120 und 80');
          return true;
        }
        if (validation === 'diastolicNotBelowSystolic') {
          ctx.toast('Der obere Wert muss größer sein als der untere');
          return true;
        }
        if (!draft.date || draft.date > ctx.today()) {
          ctx.toast('Bitte ein gültiges Datum wählen');
          return true;
        }
        ctx.store.put('bp', this.id ?? newId('b'), {
          date: draft.date,
          time: draft.time,
          sys,
          dia,
          pulse: normalizePulse(parseNumber(draft.pulse)),
          arm: draft.arm,
          note: draft.note.trim().slice(0, 200),
        });
        ctx.sheets.close();
        if (ctx.state.view !== 'home') {
          ctx.state.view = 'body';
          ctx.state.bodyTab = 'bp';
        }
        ctx.render();
        ctx.toast('Messung gespeichert');
        return true;
      }
      case 'delBp': {
        if (!this.confirmDelete) {
          this.readInputs();
          this.confirmDelete = true;
          ctx.sheets.redraw();
          return true;
        }
        if (!this.id) return true;
        const id = this.id;
        const removed = ctx.store.data.bp[id]!;
        ctx.store.remove('bp', id);
        ctx.sheets.close();
        ctx.render();
        ctx.toast('Messung gelöscht', () => {
          ctx.store.put('bp', id, removed);
          ctx.render();
        });
        return true;
      }
      default:
        return false;
    }
  }
}
