/**
 * Backup export and import (one JSON file).
 * Imported data is validated and sanitised field by field; unknown fields are dropped.
 */
import { isDateKey, isTimeOfDay, toDateKey } from '../core/dates';
import { parseNumber } from '../core/format';
import { isValidId, newId } from '../core/ids';
import type { BpReading } from '../domain/bloodPressure';
import { DEFAULT_GOALS, type Goals } from '../domain/goals';
import {
  type DayLog,
  type DiaryEntry,
  type Dish,
  type DishItem,
  type Food,
  type FoodIdentity,
  identityOf,
  MAX_NAME_LENGTH,
  MEAL_IDS,
  type MealId,
  normalizeBrand,
  NUTRIENT_KEYS,
  type Nutrients,
  unitOf,
} from '../domain/nutrition';
import { isWorkoutType, type Workout } from '../domain/sport';
import { MAX_STEPS_PER_DAY } from '../domain/steps';
import { normalizeSupps } from '../domain/supplements';
import type { WeightEntry } from '../domain/weight';
import { migrateDocument } from './migrations';
import {
  type AppData,
  COLLECTIONS,
  DATA_FORMAT_VERSION,
  DEFAULT_PREFS,
  normalizeMealList,
  type Prefs,
  SECTION_KEYS,
} from './schema';
import type { Store } from './Store';

export const BACKUP_APP_ID = 'health-tracker';

export function createBackup(data: AppData, now: Date = new Date()): { fileName: string; json: string } {
  const json = JSON.stringify({
    app: BACKUP_APP_ID,
    v: DATA_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    ...data,
  });
  return { fileName: `health-backup-${toDateKey(now)}.json`, json };
}

type UnknownRecord = Record<string, unknown>;
const isRecord = (v: unknown): v is UnknownRecord => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string => String(v ?? '').slice(0, max);
const time = (v: unknown): string => (isTimeOfDay(v) ? v : '');
const optionalNumber = (v: unknown): number | '' => (parseNumber(v) > 0 ? parseNumber(v) : '');

export function sanitizeNutrients(v: unknown): Nutrients {
  const source = isRecord(v) ? v : {};
  return Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, parseNumber(source[key])]),
  ) as unknown as Nutrients;
}

/** Name and brand (brand left out if empty). */
export function sanitizeIdentity(v: UnknownRecord): FoodIdentity {
  return identityOf({ name: text(v.name, MAX_NAME_LENGTH).trim(), brand: normalizeBrand(v.brand) });
}

export function sanitizeFood(v: UnknownRecord): Food {
  const { o: _fruitVeg, ...nutrients } = sanitizeNutrients(v); // fruit & veg comes from `og`
  return {
    ...sanitizeIdentity(v),
    u: unitOf({ u: String(v.u) }),
    ...nutrients,
    og: Boolean(v.og),
    pl: text(v.pl, 40),
    pg: parseNumber(v.pg),
    ts: parseNumber(v.ts) || Date.now(),
  };
}

export function sanitizeDish(v: UnknownRecord): Dish {
  const items: DishItem[] = (Array.isArray(v.items) ? v.items : [])
    .filter(isRecord)
    .slice(0, 100)
    .map((it) => ({
      id: text(it.id, 120),
      ...sanitizeIdentity(it),
      g: parseNumber(it.g),
      u: unitOf({ u: String(it.u) }),
      per: sanitizeNutrients(it.per),
    }));
  return {
    name: text(v.name, MAX_NAME_LENGTH).trim(),
    n: Math.max(1, parseNumber(v.n) || 1),
    items,
    ts: parseNumber(v.ts) || Date.now(),
  };
}

export function sanitizeEntry(v: UnknownRecord): DiaryEntry {
  const entry: DiaryEntry = {
    id: isValidId(String(v.id)) ? String(v.id) : newId('e'),
    t: v.t === 'd' ? 'd' : 'f',
    ref: text(v.ref, 120),
    ...sanitizeIdentity(v),
    q: parseNumber(v.q),
    u: text(v.u || 'g', 12),
    per: sanitizeNutrients(v.per),
    m: (MEAL_IDS as readonly unknown[]).includes(v.m) ? (v.m as MealId) : 's',
  };
  if (parseNumber(v.pg) > 0 && v.pl) {
    entry.pl = text(v.pl, 40);
    entry.pg = parseNumber(v.pg);
  }
  return entry;
}

export function sanitizeDay(date: string, v: UnknownRecord): DayLog {
  const day: DayLog = {
    date,
    entries: (Array.isArray(v.entries) ? v.entries : []).filter(isRecord).slice(0, 300).map(sanitizeEntry),
  };
  if (parseNumber(v.w) > 0) day.w = parseNumber(v.w);
  const supps = normalizeSupps(v.supps);
  if (supps.length) day.supps = supps;
  return day;
}

export function sanitizeWorkout(v: UnknownRecord): Workout {
  return {
    type: isWorkoutType(v.type) ? v.type : 'other',
    date: String(v.date),
    time: time(v.time),
    dur: parseNumber(v.dur),
    dist: optionalNumber(v.dist),
    kcal: optionalNumber(v.kcal),
    int: v.int === 'l' || v.int === 'm' || v.int === 'h' ? v.int : '',
    note: text(v.note, 200),
  };
}

export function sanitizeWeight(v: UnknownRecord): WeightEntry {
  return { date: String(v.date), time: time(v.time), kg: parseNumber(v.kg), note: text(v.note, 200) };
}

export function sanitizeBp(v: UnknownRecord): BpReading {
  return {
    date: String(v.date),
    time: time(v.time),
    sys: Math.round(parseNumber(v.sys)),
    dia: Math.round(parseNumber(v.dia)),
    pulse: Math.round(parseNumber(v.pulse)) || '',
    arm: v.arm === 'l' || v.arm === 'r' ? v.arm : '',
    note: text(v.note, 200),
  };
}

export type BackupContent = Partial<AppData>;

/** Top-level sections a backup must contain at least one of. */
const BACKUP_SECTIONS = ['goals', 'prefs', ...COLLECTIONS] as const;

export type ParsedBackup =
  | { ok: true; content: BackupContent; count: number }
  | { ok: false; error: 'invalidJson' | 'invalidFormat' | 'newerVersion' };

/**
 * Parses a backup file: migrates it to the current format, then validates and sanitises every
 * record. Also accepts backups of earlier versions and of the earlier single-file app.
 */
export function parseBackup(json: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'invalidJson' };
  }
  if (!isRecord(raw) || !BACKUP_SECTIONS.some((key) => isRecord(raw[key])))
    return { ok: false, error: 'invalidFormat' };
  const { doc, fromNewerVersion } = migrateDocument(raw);
  if (fromNewerVersion) return { ok: false, error: 'newerVersion' };

  const content: BackupContent = {};
  let count = 0;
  const collect = <T>(
    source: unknown,
    accept: (id: string, v: UnknownRecord) => T | null,
  ): Record<string, T> | undefined => {
    if (!isRecord(source)) return undefined;
    const out: Record<string, T> = {};
    for (const [id, value] of Object.entries(source)) {
      if (!isRecord(value)) continue;
      const item = accept(id, value);
      if (item !== null) {
        out[id] = item;
        count++;
      }
    }
    return out;
  };

  if (isRecord(doc.goals)) {
    const goals: Goals = { ...DEFAULT_GOALS };
    for (const key of Object.keys(DEFAULT_GOALS) as (keyof Goals)[]) {
      if (key in doc.goals) goals[key] = Math.max(0, parseNumber(doc.goals[key]));
    }
    content.goals = goals;
  }
  if (isRecord(doc.prefs)) {
    const prefs: Prefs = { ...DEFAULT_PREFS, collapsedMeals: normalizeMealList(doc.prefs.collapsedMeals) };
    for (const key of SECTION_KEYS) {
      if (key in doc.prefs) prefs[key] = doc.prefs[key] !== false;
    }
    content.prefs = prefs;
  }
  const hasName = (v: UnknownRecord) => text(v.name, MAX_NAME_LENGTH).trim() !== '';
  const foods = collect(doc.foods, (id, v) => (isValidId(id) && hasName(v) ? sanitizeFood(v) : null));
  if (foods) content.foods = foods;
  const dishes = collect(doc.dishes, (id, v) =>
    isValidId(id) && hasName(v) && Array.isArray(v.items) ? sanitizeDish(v) : null,
  );
  if (dishes) content.dishes = dishes;
  const days = collect(doc.days, (id, v) => (isDateKey(id) ? sanitizeDay(id, v) : null));
  if (days) content.days = days;
  if (isRecord(doc.steps)) {
    const steps: Record<string, number> = {};
    for (const [day, value] of Object.entries(doc.steps)) {
      const n = parseNumber(value);
      if (isDateKey(day) && n >= 0 && n < MAX_STEPS_PER_DAY) {
        steps[day] = Math.round(n);
        count++;
      }
    }
    content.steps = steps;
  }
  const workouts = collect(doc.workouts, (id, v) =>
    isValidId(id) && isDateKey(v.date) ? sanitizeWorkout(v) : null,
  );
  if (workouts) content.workouts = workouts;
  const weights = collect(doc.weights, (id, v) =>
    isValidId(id) && isDateKey(v.date) && parseNumber(v.kg) > 0 ? sanitizeWeight(v) : null,
  );
  if (weights) content.weights = weights;
  const bp = collect(doc.bp, (id, v) =>
    isValidId(id) && isDateKey(v.date) && parseNumber(v.sys) > 0 ? sanitizeBp(v) : null,
  );
  if (bp) content.bp = bp;

  return { ok: true, content, count };
}

/** Merges backup content into the store: records with the same id are replaced, others are kept. */
export function applyBackup(store: Store, content: BackupContent): boolean {
  return store.batch((data) => {
    if (content.goals) data.goals = { ...content.goals };
    if (content.prefs) data.prefs = { ...content.prefs };
    Object.assign(data.foods, content.foods);
    Object.assign(data.dishes, content.dishes);
    Object.assign(data.days, content.days);
    Object.assign(data.steps, content.steps);
    Object.assign(data.workouts, content.workouts);
    Object.assign(data.weights, content.weights);
    Object.assign(data.bp, content.bp);
  });
}
