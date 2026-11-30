/** Sport: workout types, pace calculation and weekly totals. */
import { addDays, type DateKey, timestampOf, weekStart } from '../core/dates';
import { parseNumber } from '../core/format';
import { sum } from '../core/math';

export type WorkoutType = 'run' | 'walk' | 'bike' | 'swim' | 'gym' | 'fit' | 'yoga' | 'other';
/** '' = not set, 'l' = light, 'm' = moderate, 'h' = hard */
export type Intensity = '' | 'l' | 'm' | 'h';

export interface Workout {
  type: WorkoutType;
  date: DateKey;
  /** "HH:MM" or '' */
  time: string;
  /** Duration in minutes */
  dur: number;
  /** Distance in km ('' = none) */
  dist: number | '';
  /** Energy in kcal ('' = none) */
  kcal: number | '';
  int: Intensity;
  note: string;
}

export interface WorkoutTypeInfo {
  id: WorkoutType;
  /** Chart colour */
  color: string;
  hasDistance: boolean;
}

/** All known types. Older entries may use types that can no longer be selected. */
export const WORKOUT_TYPES: readonly WorkoutTypeInfo[] = [
  { id: 'run', color: '#ea6a10', hasDistance: true },
  { id: 'walk', color: '#c79a12', hasDistance: true },
  { id: 'bike', color: '#139a6b', hasDistance: true },
  { id: 'swim', color: '#1d7fe0', hasDistance: true },
  { id: 'gym', color: '#7a4a9e', hasDistance: false },
  { id: 'fit', color: '#d02e55', hasDistance: false },
  { id: 'yoga', color: '#2a9d8f', hasDistance: false },
  { id: 'other', color: '#8a8a86', hasDistance: false },
];

/** Types offered when adding a workout. */
export const SELECTABLE_WORKOUT_TYPES: readonly WorkoutType[] = ['run', 'bike', 'swim', 'gym'];

export function isWorkoutType(value: unknown): value is WorkoutType {
  return WORKOUT_TYPES.some((t) => t.id === value);
}

export function workoutTypeInfo(type: string): WorkoutTypeInfo {
  return WORKOUT_TYPES.find((t) => t.id === type) ?? WORKOUT_TYPES[WORKOUT_TYPES.length - 1]!;
}

export interface TimedWorkout extends Workout {
  id: string;
  /** Timestamp for sorting and charts */
  t: number;
}

export function sortedWorkouts(workouts: Readonly<Record<string, Workout>>): TimedWorkout[] {
  return Object.entries(workouts)
    .map(([id, w]) => ({ ...w, id, t: timestampOf(w.date, w.time) }))
    .sort((a, b) => a.t - b.t);
}

/** pace = min/km (run, walk), swimPace = min/100 m, speed = km/h (bike). */
export type PaceKind = 'pace' | 'swimPace' | 'speed';

export interface Pace {
  kind: PaceKind;
  value: number;
}

export function paceOf(w: Pick<Workout, 'type' | 'dur' | 'dist'>): Pace | null {
  const km = parseNumber(w.dist);
  const minutes = parseNumber(w.dur);
  if (!(km > 0 && minutes > 0)) return null;
  if (w.type === 'bike') return { kind: 'speed', value: km / (minutes / 60) };
  if (w.type === 'swim') return { kind: 'swimPace', value: minutes / (km * 10) };
  return { kind: 'pace', value: minutes / km };
}

/** Workouts in the Monday-to-Sunday week that contains `today`. */
export function workoutsInWeek<T extends Pick<Workout, 'date'>>(list: readonly T[], today: DateKey): T[] {
  const start = weekStart(today);
  const end = addDays(start, 6);
  return list.filter((w) => w.date >= start && w.date <= end);
}

export function totalMinutes(list: readonly Pick<Workout, 'dur'>[]): number {
  return sum(list.map((w) => parseNumber(w.dur)));
}

export function totalDistance(list: readonly Pick<Workout, 'dist'>[]): number {
  return sum(list.map((w) => parseNumber(w.dist)));
}

export function totalCalories(list: readonly Pick<Workout, 'kcal'>[]): number {
  return sum(list.map((w) => parseNumber(w.kcal)));
}
