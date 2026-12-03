/** Shared UI types: state, context passed to views and sheets, and their interfaces. */
import type { DateKey } from '../core/dates';
import type { SafeHtml } from '../core/html';
import type { GoalKey } from '../domain/goals';
import type { RangeState } from '../domain/ranges';
import type { WorkoutType } from '../domain/sport';
import type { SectionKey } from '../storage/schema';
import type { Store } from '../storage/Store';
import type { ChartRegistry } from './charts/ChartRegistry';
import type { SheetHost } from './SheetHost';

export type ViewName = 'home' | 'nut' | 'steps' | 'sport' | 'body' | 'settings';
export type NutritionTab = 'diary' | 'trend' | 'foods' | 'dishes';
export type BodyTab = 'weight' | 'bp';
export type NutritionMetric = 'k' | 'mac' | 'w' | 'o' | 'b' | 's' | 'sf';
export type RangeSection = 'nut' | 'steps' | 'sport' | 'weight' | 'bp';

export interface UiState {
  view: ViewName;
  nutritionTab: NutritionTab;
  bodyTab: BodyTab;
  nutritionMetric: NutritionMetric;
  sportFilter: WorkoutType | 'all';
  showPulse: boolean;
  /** Day shown in the nutrition diary */
  day: DateKey;
  ranges: Record<RangeSection, RangeState>;
  foodQuery: string;
  dishQuery: string;
  /** Amount in the water field (ml, as typed); kept while the app is open */
  waterAmount: string;
}

export interface Environment {
  readonly version: string;
  readonly standalone: boolean;
  persistentStorage: boolean;
  serviceWorkerActive(): boolean;
}

/** Everything views and sheets need from the application. */
export interface AppContext {
  readonly store: Store;
  readonly state: UiState;
  readonly sheets: SheetHost;
  readonly charts: ChartRegistry;
  readonly env: Environment;
  today(): DateKey;
  goal(key: GoalKey): number;
  isEnabled(section: SectionKey): boolean;
  render(): void;
  navigate(view: ViewName): void;
  toast(message: string, undo?: () => void): void;
}

/** Element data attributes of the clicked element. */
export type ActionData = DOMStringMap;

/** Common event hooks of views and sheets. Each returns true if it handled the event. */
export interface Interactive {
  handleAction?(action: string, data: ActionData, element: HTMLElement): boolean;
  handleInput?(element: HTMLInputElement | HTMLTextAreaElement): boolean;
  handleChange?(element: HTMLInputElement): boolean;
  handleEnter?(element: HTMLInputElement): boolean;
}

export interface View extends Interactive {
  render(): SafeHtml;
}

export interface Sheet extends Interactive {
  render(): SafeHtml;
  /** Sheet to return to with the back button. */
  readonly previous?: Sheet;
  /** Full height, so the layout does not move while its content changes (e.g. search results). */
  readonly tall?: boolean;
}
