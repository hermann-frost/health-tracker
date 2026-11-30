import { formatNumber, parseNumber, toInputValue } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { DEFAULT_GOALS, type GoalKey, type Goals, macroSummary } from '../../domain/goals';
import { checkForUpdate } from '../../platform/serviceWorker';
import { shareFile } from '../../platform/share';
import { applyBackup, createBackup, parseBackup } from '../../storage/backup';
import type { SectionKey } from '../../storage/schema';
import { ICONS } from '../icons';
import { SECTION_INFO } from '../labels';
import type { ActionData, AppContext, View } from '../types';

type GoalRow = [key: GoalKey, label: string, unit: string];

const GOAL_GROUPS: ReadonlyArray<[title: string, rows: readonly GoalRow[]]> = [
  [
    'Ernährung',
    [
      ['k', 'Energie', 'kcal'],
      ['p', 'Protein', 'g'],
      ['c', 'Kohlenhydrate', 'g'],
      ['f', 'Fett', 'g'],
      ['sf', 'Gesättigte Fettsäuren, höchstens', 'g'],
      ['s', 'Zucker, höchstens', 'g'],
      ['b', 'Ballaststoffe, mind.', 'g'],
      ['o', 'Obst & Gemüse', 'g'],
      ['w', 'Wasser', 'ml'],
    ],
  ],
  [
    'Bewegung',
    [
      ['steps', 'Schritte pro Tag', 'Schr.'],
      ['sportMin', 'Sport pro Woche', 'min'],
    ],
  ],
  [
    'Körper',
    [
      ['height', 'Körpergröße', 'cm'],
      ['wGoal', 'Zielgewicht', 'kg'],
    ],
  ],
];

const OPTIONAL_GOALS: ReadonlySet<GoalKey> = new Set(['height', 'wGoal']);

/** Visible areas, goals, backup and app info. */
export class SettingsView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const { ctx } = this;
    const goals = ctx.store.data.goals;
    return html`<header class="top"><div><button class="pill lite back" data-act="go" data-v="home">${ICONS.back}<span>Übersicht</span></button><h1>Einstellungen</h1></div></header>
      <h2 class="sec first">Bereiche</h2><p class="hint">Ausgeblendete Bereiche verschwinden aus der Leiste und der Übersicht. Die Daten bleiben gespeichert.</p>
      ${SECTION_INFO.map(
        ([key, label, description]) =>
          html`<button class="tog" data-act="sec" data-k="${key}" aria-pressed="${String(ctx.isEnabled(key))}"><span><b>${label}</b><small>${description}</small></span><span class="sw"></span></button>`,
      )}
      <h2 class="sec">Ziele</h2><form id="gf" autocomplete="off">${GOAL_GROUPS.map(
        ([title, rows]) =>
          html`<div class="label"><div class="lh"><b>${title}</b></div>${rows.map(
            ([key, label, unit], i) =>
              html`<label class="r${i === 0 && title === 'Ernährung' ? ' big' : ''}" for="g-${key}"><span>${label}</span><span class="iu"><input id="g-${key}" inputmode="decimal" value="${goals[key] > 0 ? toInputValue(goals[key]) : ''}" placeholder="${OPTIONAL_GOALS.has(key) ? '–' : toInputValue(DEFAULT_GOALS[key])}"><em>${unit}</em></span></label>`,
          )}</div>${title === 'Ernährung' ? html`<p class="hint" id="gh">${this.macroHint(goals)}</p>` : ''}`,
      )}</form>
      <p class="hint">Richtwerte für Erwachsene: rund 1,5 l trinken, mindestens 30 g Ballaststoffe und 5 Portionen Obst und Gemüse (etwa 550 g) laut DGE. Laut WHO höchstens 10 % der Energie aus gesättigten Fettsäuren (bei 2.200 kcal rund 24 g) und 150 bis 300 Minuten moderate Bewegung pro Woche.</p>
      <button class="btn pri wide" data-act="savegoals">Ziele speichern</button>
      <h2 class="sec">Deine Daten</h2><p class="hint">Alles bleibt auf diesem iPhone. Die App schickt nichts ins Internet und funktioniert offline.${ctx.env.persistentStorage ? ' Der Speicher ist als dauerhaft markiert.' : ''} Wenn du die App vom Home-Bildschirm löschst, sind die Daten weg. Sichere deshalb ab und zu ein Backup in der Dateien-App.</p>
      <div class="acts"><button class="btn" data-act="export">Backup sichern</button><label class="btn" for="impf">Backup laden<input type="file" id="impf" class="vh" accept=".json,application/json,text/plain"></label></div>
      <details class="imp"><summary>Backup als Text einfügen</summary><textarea id="imp" class="mono" placeholder="Backup-Text hier einfügen"></textarea><div class="acts"><button class="btn" data-act="import">Importieren</button></div></details>
      <h2 class="sec">App</h2><p class="hint">Version ${ctx.env.version}. ${ctx.env.serviceWorkerActive() ? 'Offline bereit.' : 'Noch nicht offline bereit – öffne die App einmal mit Internet.'} Ist das iPhone online, lädt die App neue Versionen automatisch beim Öffnen.</p>
      <div class="acts"><button class="btn" data-act="update">Nach Update suchen</button></div>`;
  }

  private macroHint(goals: Pick<Goals, 'k' | 'p' | 'c' | 'f'>): string {
    const summary = macroSummary(goals);
    if (!summary) return '';
    let text = `Deine Makros ergeben ${formatNumber(summary.kcal)} kcal: Protein ${summary.proteinPct} %, Kohlenhydrate ${summary.carbsPct} %, Fett ${summary.fatPct} %.`;
    if (goals.k > 0 && Math.abs(summary.difference) / goals.k > 0.05) {
      text += ` Das sind ${formatNumber(Math.abs(summary.difference))} kcal ${summary.difference > 0 ? 'mehr' : 'weniger'} als dein Kalorienziel.`;
    }
    return text;
  }

  private readGoals(): Goals {
    const goals: Goals = { ...this.ctx.store.data.goals };
    for (const [, rows] of GOAL_GROUPS) {
      for (const [key] of rows) {
        const input = document.getElementById(`g-${key}`) as HTMLInputElement | null;
        if (input) goals[key] = Math.max(0, parseNumber(input.value));
      }
    }
    return goals;
  }

  handleAction(action: string, data: ActionData): boolean {
    const { ctx } = this;
    switch (action) {
      case 'sec': {
        const key = data.k as SectionKey;
        ctx.store.setPrefs({ ...ctx.store.data.prefs, [key]: !ctx.isEnabled(key) });
        ctx.render();
        return true;
      }
      case 'savegoals': {
        const goals = this.readGoals();
        if (!(goals.k > 0)) {
          ctx.toast('Bitte ein Kalorienziel eingeben');
          return true;
        }
        ctx.store.setGoals(goals);
        ctx.render();
        ctx.toast('Ziele gespeichert');
        return true;
      }
      case 'export':
        void this.exportBackup();
        return true;
      case 'import': {
        const field = document.getElementById('imp') as HTMLTextAreaElement | null;
        if (field) this.importBackup(field.value);
        return true;
      }
      case 'update':
        ctx.toast('Suche nach Update …');
        void checkForUpdate().then(() => setTimeout(() => location.reload(), 1200));
        return true;
      default:
        return false;
    }
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (!/^g-[kpcf]$/.test(element.id)) return false;
    const hint = document.getElementById('gh');
    if (hint) hint.textContent = this.macroHint(this.readGoals());
    return true;
  }

  handleChange(element: HTMLInputElement): boolean {
    if (element.id !== 'impf' || !element.files?.[0]) return false;
    const reader = new FileReader();
    reader.onload = () => this.importBackup(String(reader.result ?? ''));
    reader.onerror = () => this.ctx.toast('Datei konnte nicht gelesen werden');
    reader.readAsText(element.files[0]);
    element.value = '';
    return true;
  }

  private async exportBackup(): Promise<void> {
    const { fileName, json } = createBackup(this.ctx.store.data);
    const result = await shareFile(fileName, json);
    if (result === 'shared') this.ctx.toast('Backup gesichert');
    else if (result === 'downloaded') this.ctx.toast('Backup gespeichert');
    else if (result === 'failed') {
      const details = document.querySelector<HTMLDetailsElement>('details.imp');
      const field = document.getElementById('imp') as HTMLTextAreaElement | null;
      if (details && field) {
        details.open = true;
        field.value = json;
        field.focus();
        field.select();
      }
      this.ctx.toast('Text ist markiert, bitte selbst kopieren');
    }
  }

  private importBackup(text: string): void {
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      this.ctx.toast('Das ist kein gültiges Backup');
      return;
    }
    applyBackup(this.ctx.store, parsed.content);
    this.ctx.render();
    this.ctx.toast(`Importiert: ${parsed.count} Einträge`);
  }
}
