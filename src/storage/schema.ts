/**
 * Persistent data model (stored as one JSON document in localStorage).
 *
 * Format version 3. Older documents (from the single-file app) use the same shape
 * and are migrated by key; see Store.
 */
import type { DateKey } from '../core/dates';
import type { BpReading } from '../domain/bloodPressure';
import { DEFAULT_GOALS, type Goals } from '../domain/goals';
import type { DayLog, Dish, Food } from '../domain/nutrition';
import type { Workout } from '../domain/sport';
import type { WeightEntry } from '../domain/weight';

export const STORAGE_KEY = 'health-tracker-v1';
/** Keys used by earlier versions of the app; read once if STORAGE_KEY is empty. */
export const LEGACY_STORAGE_KEYS: readonly string[] = ['kalorien-makros-offline-v1'];
export const DATA_FORMAT_VERSION = 3;

/** Which areas are visible. */
export interface Prefs {
  nut: boolean;
  steps: boolean;
  sport: boolean;
  weight: boolean;
  bp: boolean;
}

export type SectionKey = keyof Prefs;

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({
  nut: true,
  steps: true,
  sport: true,
  weight: true,
  bp: true,
});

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

/** Merges a stored document into a complete AppData (missing parts get defaults). */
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
    for (const key of Object.keys(DEFAULT_PREFS) as SectionKey[]) {
      if (key in raw.prefs) data.prefs[key] = raw.prefs[key] !== false;
    }
  }
  return data;
}
