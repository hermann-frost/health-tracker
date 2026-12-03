/**
 * Persistent data model (stored as one JSON document in localStorage, with its format
 * version in `v`). Changes to the shape need a migration step in ./migrations.
 */
import type { DateKey } from '../core/dates';
import type { BpReading } from '../domain/bloodPressure';
import { DEFAULT_GOALS, type Goals } from '../domain/goals';
import { type DayLog, type Dish, type Food, MEAL_IDS, type MealId } from '../domain/nutrition';
import type { Workout } from '../domain/sport';
import type { WeightEntry } from '../domain/weight';

export const STORAGE_KEY = 'health-tracker-v1';
/** Keys used by earlier versions of the app; read once if STORAGE_KEY is empty. */
export const LEGACY_STORAGE_KEYS: readonly string[] = ['kalorien-makros-offline-v1'];
/** Current format version. Bump it together with a new step in ./migrations. */
export const DATA_FORMAT_VERSION = 5;

/** The areas of the app, each of which can be hidden. */
export type SectionKey = 'nut' | 'steps' | 'sport' | 'weight' | 'bp';
export const SECTION_KEYS: readonly SectionKey[] = ['nut', 'steps', 'sport', 'weight', 'bp'];

/** User preferences: visible areas and the meals collapsed in the nutrition diary. */
export interface Prefs extends Record<SectionKey, boolean> {
  collapsedMeals: readonly MealId[];
}

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({
  nut: true,
  steps: true,
  sport: true,
  weight: true,
  bp: true,
  collapsedMeals: Object.freeze([]),
});

/** Valid, distinct meal ids in diary order. */
export function normalizeMealList(value: unknown): MealId[] {
  return Array.isArray(value) ? MEAL_IDS.filter((meal) => value.includes(meal)) : [];
}

export interface AppData {
  goals: Goals;
  prefs: Prefs;
  foods: Record<string, Food>;
  dishes: Record<string, Dish>;
  /** Diary and water per day */
  days: Record<DateKey, DayLog>;
  /** Steps per day */
  steps: Record<DateKey, number>;
  workouts: Record<string, Workout>;
  weights: Record<string, WeightEntry>;
  bp: Record<string, BpReading>;
}

export type CollectionName = 'foods' | 'dishes' | 'days' | 'steps' | 'workouts' | 'weights' | 'bp';

export const COLLECTIONS: readonly CollectionName[] = [
  'foods',
  'dishes',
  'days',
  'steps',
  'workouts',
  'weights',
  'bp',
];

export function createEmptyData(): AppData {
  return {
    goals: { ...DEFAULT_GOALS },
    prefs: { ...DEFAULT_PREFS },
    foods: {},
    dishes: {},
    days: {},
    steps: {},
    workouts: {},
    weights: {},
    bp: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Turns a stored document of the current format into a complete AppData: missing parts get
 * defaults, unknown fields are dropped. Run migrateDocument first for older documents.
 */
export function normalizeData(raw: unknown): AppData {
  const data = createEmptyData();
  if (!isRecord(raw)) return data;
  for (const name of COLLECTIONS) {
    if (isRecord(raw[name])) (data as unknown as Record<string, unknown>)[name] = raw[name];
  }
  if (isRecord(raw.goals)) {
    for (const key of Object.keys(DEFAULT_GOALS) as (keyof Goals)[]) {
      const value = Number(raw.goals[key]);
      if (key in raw.goals && Number.isFinite(value)) data.goals[key] = value;
    }
  }
  if (isRecord(raw.prefs)) {
    for (const key of SECTION_KEYS) {
      if (key in raw.prefs) data.prefs[key] = raw.prefs[key] !== false;
    }
    data.prefs.collapsedMeals = normalizeMealList(raw.prefs.collapsedMeals);
  }
  return data;
}
