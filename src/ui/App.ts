import { type DateKey, todayKey } from '../core/dates';
import { html } from '../core/html';
import { type GoalKey, goalValue } from '../domain/goals';
import { resolveRange } from '../domain/ranges';
import { parseStepsText, stepsPayloadFromHash } from '../domain/steps';
import { getLocalStorage } from '../platform/environment';
import { PendingFlag } from '../platform/PendingFlag';
import { homeScreenAppUrl, openAppUrl, shortcutRunUrl } from '../platform/shortcuts';
import type { SectionKey } from '../storage/schema';
import type { Store } from '../storage/Store';
import { ChartRegistry } from './charts/ChartRegistry';
import { TAB_ICONS } from './icons';
import { DEFAULT_WATER_STEP_ML, STEPS_SHORTCUT_NAME } from './labels';
import { importSteps } from './shared';
import { StepsPasteSheet } from './sheets/StepsPasteSheet';
import { SheetHost } from './SheetHost';
import { Toast } from './Toast';
import type { AppContext, Environment, RangeSection, UiState, View, ViewName } from './types';
import { BodyView } from './views/BodyView';
import { HomeView } from './views/HomeView';
import { NutritionView } from './views/NutritionView';
import { SettingsView } from './views/SettingsView';
import { SportView } from './views/SportView';
import { StepsView } from './views/StepsView';

export interface AppElements {
  main: HTMLElement;
  tabs: HTMLElement;
  sheet: HTMLElement;
  sheetPanel: HTMLElement;
  sheetContent: HTMLElement;
  toast: HTMLElement;
}

const TABS: ReadonlyArray<[ViewName, string, keyof typeof TAB_ICONS]> = [
  ['home', 'Übersicht', 'home'],
  ['nut', 'Ernährung', 'nut'],
  ['steps', 'Schritte', 'steps'],
  ['sport', 'Sport', 'sport'],
  ['body', 'Körper', 'body'],
];

/** Application shell: owns the UI state, renders the current view and routes events. */
export class App implements AppContext {
  readonly state: UiState;
  readonly sheets: SheetHost;
  readonly charts = new ChartRegistry();
  private readonly toastBox: Toast;
  private readonly views: Record<ViewName, View>;
  private currentDay: DateKey;
  /** Set while the Shortcut "Schritte holen" runs; the app asks to paste the steps on return. */
  private readonly stepsRequest = new PendingFlag(
    getLocalStorage(),
    'health-tracker-steps-request',
    10 * 60_000,
  );

  constructor(
    readonly store: Store,
    private readonly el: AppElements,
    readonly env: Environment,
  ) {
    this.currentDay = todayKey();
    this.state = {
      view: 'home',
      nutritionTab: 'diary',
      bodyTab: 'weight',
      nutritionMetric: 'k',
      sportFilter: 'all',
      showPulse: false,
      day: this.currentDay,
      ranges: {
        nut: { key: '30' },
        steps: { key: '30' },
        sport: { key: '30' },
        weight: { key: '90' },
        bp: { key: '30' },
      },
      foodQuery: '',
      dishQuery: '',
      waterAmount: String(DEFAULT_WATER_STEP_ML),
    };
    this.sheets = new SheetHost(el.sheet, el.sheetContent, el.sheetPanel);
    this.toastBox = new Toast(el.toast);
    this.views = {
      home: new HomeView(this),
      nut: new NutritionView(this),
      steps: new StepsView(this),
      sport: new SportView(this),
      body: new BodyView(this),
      settings: new SettingsView(this),
    };
  }

  start(): void {
    this.store.onPersistError = () => this.toast('Speichern nicht möglich – Speicher voll oder gesperrt');
    this.bindEvents();
    this.render();
    this.importStepsFromHash();
    this.offerStepsFromShortcut();
  }

  // ---------- AppContext ----------

  today(): DateKey {
    return this.currentDay;
  }

  goal(key: GoalKey): number {
    return goalValue(this.store.data.goals, key);
  }

  isEnabled(section: SectionKey): boolean {
    return this.store.data.prefs[section] !== false;
  }

  navigate(view: ViewName): void {
    this.state.view = view;
    this.el.main.scrollTop = 0;
    this.render();
  }

  toast(message: string, undo?: () => void): void {
    this.toastBox.show(message, undo);
  }

  render(): void {
    if (!this.isVisible(this.state.view)) this.state.view = 'home';
    const { main } = this.el;
    const active = document.activeElement;
    const focus =
      (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
      active.id &&
      main.contains(active) &&
      active.type !== 'file' &&
      active.type !== 'date'
        ? { id: active.id, value: active.value, start: active.selectionStart, end: active.selectionEnd }
        : null;
    const scroll = main.scrollTop;
    this.charts.reset();
    main.innerHTML = this.views[this.state.view].render().value;
    main.scrollTop = scroll;
    this.renderTabs();
    this.charts.mount(main);
    if (focus) {
      const field = document.getElementById(focus.id);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.value = focus.value;
        field.focus({ preventScroll: true });
        try {
          field.setSelectionRange(focus.start, focus.end);
        } catch {
          // some input types do not support selection
        }
      }
    }
  }

  // ---------- internals ----------

  private isVisible(view: ViewName): boolean {
    if (view === 'home' || view === 'settings') return true;
    if (view === 'body') return this.isEnabled('weight') || this.isEnabled('bp');
    return this.isEnabled(view);
  }

  private renderTabs(): void {
    const tabs = TABS.filter(([view]) => this.isVisible(view));
    this.el.tabs.style.gridTemplateColumns = `repeat(${tabs.length}, minmax(0, 1fr))`;
    this.el.tabs.innerHTML = html`${tabs.map(
      ([view, label, icon]) =>
        html`<button data-act="go" data-v="${view}" aria-current="${this.state.view === view ? 'page' : 'false'}">${TAB_ICONS[icon]}${label}</button>`,
    )}`.value;
  }

  private target(element: Element): View | (View & { previous?: unknown }) | null {
    if (this.sheets.isOpen && this.sheets.contains(element)) return this.sheets.current;
    return this.views[this.state.view];
  }

  private bindEvents(): void {
    document.addEventListener('click', (event) => {
      const element = (event.target as Element).closest<HTMLElement>('[data-act]');
      if (!element) return;
      const action = element.dataset.act!;
      if (this.handleGlobalAction(action, element.dataset)) return;
      this.target(element)?.handleAction?.(action, element.dataset, element);
    });
    document.addEventListener('input', (event) => {
      const element = event.target;
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
        this.target(element)?.handleInput?.(element);
    });
    document.addEventListener('change', (event) => {
      const element = event.target;
      if (!(element instanceof HTMLInputElement)) return;
      if (this.handleRangeInput(element)) return;
      this.target(element)?.handleChange?.(element);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.sheets.isOpen) this.sheets.close();
      else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        if (this.target(event.target)?.handleEnter?.(event.target)) event.preventDefault();
      }
    });
    document.addEventListener('submit', (event) => event.preventDefault());
    window.addEventListener('hashchange', () => this.importStepsFromHash());
    window.addEventListener('pageshow', () => this.offerStepsFromShortcut());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      this.offerStepsFromShortcut();
      const now = todayKey();
      if (now === this.currentDay) return;
      if (this.state.day === this.currentDay) this.state.day = now;
      this.currentDay = now;
      this.render();
    });
  }

  /** Actions that work the same everywhere. */
  private handleGlobalAction(action: string, data: DOMStringMap): boolean {
    switch (action) {
      case 'go':
        if (data.b === 'weight' || data.b === 'bp') this.state.bodyTab = data.b;
        this.navigate((data.v ?? 'home') as ViewName);
        return true;
      case 'close':
        this.sheets.close();
        return true;
      case 'back':
        this.sheets.back();
        return true;
      case 'stepsFetch':
        // The sheet is ready when the Shortcut hands back; the flag reopens it if iOS reloads the app.
        this.sheets.open(new StepsPasteSheet(this));
        this.stepsRequest.set(Date.now());
        openAppUrl(shortcutRunUrl(STEPS_SHORTCUT_NAME, homeScreenAppUrl(location)));
        return true;
      case 'undo':
        this.toastBox.undo();
        return true;
      case 'rng': {
        const section = data.s as RangeSection;
        const range = this.state.ranges[section];
        if (data.k === 'custom' && range.key !== 'custom') {
          const current = resolveRange(range, this.today());
          range.from = current.from;
          range.to = current.to;
        }
        range.key = data.k as typeof range.key;
        this.render();
        return true;
      }
      default:
        return false;
    }
  }

  /** Custom date range inputs (ids "rf-<section>" and "rt-<section>"). */
  private handleRangeInput(input: HTMLInputElement): boolean {
    const match = input.id.match(/^r([ft])-(nut|steps|sport|weight|bp)$/);
    if (!match) return false;
    if (input.value) {
      const range = this.state.ranges[match[2] as RangeSection];
      if (match[1] === 'f') range.from = input.value;
      else range.to = input.value;
      this.render();
    }
    return true;
  }

  /** Imports steps passed in the URL fragment ("#steps=2026-11-30_8421;…"). */
  private importStepsFromHash(): void {
    const payload = stepsPayloadFromHash(location.hash);
    if (payload === null) return;
    history.replaceState(null, '', location.pathname + location.search);
    const rows = parseStepsText(payload, this.today());
    if (rows.length) importSteps(this, rows);
    else this.toast('Keine Schritte im Link gefunden');
  }

  /** Back from the Shortcut "Schritte holen": offer to paste the copied steps. */
  private offerStepsFromShortcut(): void {
    if (!this.stepsRequest.take(Date.now())) return;
    if (!(this.sheets.current instanceof StepsPasteSheet)) this.sheets.open(new StepsPasteSheet(this));
  }
}
