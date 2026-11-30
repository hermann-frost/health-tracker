import { describe, expect, it } from 'vitest';
import {
  isWorkoutType,
  paceOf,
  SELECTABLE_WORKOUT_TYPES,
  sortedWorkouts,
  totalCalories,
  totalDistance,
  totalMinutes,
  type Workout,
  workoutsInWeek,
  workoutTypeInfo,
} from '../../../src/domain/sport';

const workout = (values: Partial<Workout>): Workout => ({
  type: 'run',
  date: '2026-11-30',
  time: '',
  dur: 30,
  dist: '',
  kcal: '',
  int: '',
  note: '',
  ...values,
});

describe('workout types', () => {
  it('offers exactly running, cycling, swimming and strength training', () => {
    expect(SELECTABLE_WORKOUT_TYPES).toEqual(['run', 'bike', 'swim', 'gym']);
  });

  it('still knows legacy types and falls back to "other"', () => {
    expect(isWorkoutType('yoga')).toBe(true);
    expect(isWorkoutType('chess')).toBe(false);
    expect(workoutTypeInfo('chess').id).toBe('other');
    expect(workoutTypeInfo('gym').hasDistance).toBe(false);
  });
});

describe('paceOf', () => {
  it('computes min/km for running', () => {
    expect(paceOf(workout({ dur: 42, dist: 8.2 }))).toEqual({ kind: 'pace', value: 42 / 8.2 });
  });

  it('computes km/h for cycling and min/100 m for swimming', () => {
    expect(paceOf(workout({ type: 'bike', dur: 90, dist: 45 }))).toEqual({ kind: 'speed', value: 30 });
    expect(paceOf(workout({ type: 'swim', dur: 30, dist: 1.5 }))).toEqual({ kind: 'swimPace', value: 2 });
  });

  it('returns null without distance or duration', () => {
    expect(paceOf(workout({ dist: '' }))).toBeNull();
    expect(paceOf(workout({ dur: 0, dist: 5 }))).toBeNull();
  });
});

describe('workout lists', () => {
  const workouts = {
    a: workout({ date: '2026-11-30', time: '18:00', dur: 40, dist: 8, kcal: 500 }),
    b: workout({ date: '2026-11-29', dur: 60, type: 'gym' }),
    c: workout({ date: '2026-11-30', time: '07:00', dur: 20, dist: 4 }),
  };

  it('sorts by date and time', () => {
    expect(sortedWorkouts(workouts).map((w) => w.id)).toEqual(['b', 'c', 'a']);
  });

  it('filters the current week (Monday to Sunday)', () => {
    const list = sortedWorkouts(workouts);
    expect(workoutsInWeek(list, '2026-12-02').map((w) => w.id)).toEqual(['c', 'a']);
    expect(workoutsInWeek(list, '2026-11-29').map((w) => w.id)).toEqual(['b']);
  });

  it('sums minutes, distance and calories', () => {
    const list = Object.values(workouts);
    expect(totalMinutes(list)).toBe(120);
    expect(totalDistance(list)).toBe(12);
    expect(totalCalories(list)).toBe(500);
  });
});
