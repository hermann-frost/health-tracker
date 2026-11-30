/** Blood pressure: readings, classification against the home-measurement reference, averages. */
import { type DateKey, timestampOf } from '../core/dates';
import { parseNumber } from '../core/format';
import { average } from '../core/math';

export interface BpReading {
  date: DateKey;
  time: string;
  /** Systolic (mmHg) */
  sys: number;
  /** Diastolic (mmHg) */
  dia: number;
  /** Heart rate (bpm, '' = none) */
  pulse: number | '';
  /** Arm: 'l' left, 'r' right, '' not set */
  arm: '' | 'l' | 'r';
  note: string;
}

export interface TimedBp extends Omit<BpReading, 'pulse'> {
  id: string;
  t: number;
  pulse: number | null;
}

/**
 * Reference for self-measurement at home: readings of 135/85 mmHg or higher are
 * considered high (Deutsche Hochdruckliga). Below 100/60 is shown as low.
 */
export const HOME_LIMIT = Object.freeze({ sys: 135, dia: 85 });
export const LOW_LIMIT = Object.freeze({ sys: 100, dia: 60 });

export type BpClass = 'high' | 'low' | 'normal';

export function classifyBp(sys: number, dia: number): BpClass {
  if (sys >= HOME_LIMIT.sys || dia >= HOME_LIMIT.dia) return 'high';
  if (sys < LOW_LIMIT.sys || dia < LOW_LIMIT.dia) return 'low';
  return 'normal';
}

export type BpValidation = 'ok' | 'outOfRange' | 'diastolicNotBelowSystolic';

export function validateBp(sys: number, dia: number): BpValidation {
  if (!(sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160)) return 'outOfRange';
  if (dia >= sys) return 'diastolicNotBelowSystolic';
  return 'ok';
}

/** Pulse if plausible, otherwise '' (not stored). */
export function normalizePulse(value: number): number | '' {
  return value >= 25 && value <= 250 ? Math.round(value) : '';
}

export function sortedReadings(readings: Readonly<Record<string, BpReading>>): TimedBp[] {
  return Object.entries(readings)
    .map(([id, r]) => ({
      ...r,
      id,
      t: timestampOf(r.date, r.time),
      sys: parseNumber(r.sys),
      dia: parseNumber(r.dia),
      pulse: parseNumber(r.pulse) || null,
    }))
    .filter((r) => r.sys > 0 && r.dia > 0)
    .sort((a, b) => a.t - b.t);
}

export interface BpAverage {
  sys: number;
  dia: number;
  /** null if no reading has a pulse */
  pulse: number | null;
  count: number;
}

export function averageReading(list: readonly TimedBp[]): BpAverage | null {
  if (!list.length) return null;
  const pulses = list.map((r) => r.pulse).filter((p): p is number => p != null && p > 0);
  return {
    sys: average(list.map((r) => r.sys)),
    dia: average(list.map((r) => r.dia)),
    pulse: pulses.length ? average(pulses) : null,
    count: list.length,
  };
}

/** Readings with a time, split into morning (before 12:00) and the rest of the day. */
export function splitByDaytime(list: readonly TimedBp[]): { morning: TimedBp[]; evening: TimedBp[] } {
  const withTime = list.filter((r) => r.time);
  const hour = (r: TimedBp) => new Date(r.t).getHours();
  return { morning: withTime.filter((r) => hour(r) < 12), evening: withTime.filter((r) => hour(r) >= 12) };
}

export function countHigh(list: readonly TimedBp[]): number {
  return list.filter((r) => classifyBp(r.sys, r.dia) === 'high').length;
}
