import { describe, expect, it } from 'vitest';
import {
  averageReading,
  type BpReading,
  classifyBp,
  countHigh,
  normalizePulse,
  sortedReadings,
  splitByDaytime,
  validateBp,
} from '../../../src/domain/bloodPressure';

const reading = (
  date: string,
  time: string,
  sys: number,
  dia: number,
  pulse: number | '' = '',
): BpReading => ({
  date,
  time,
  sys,
  dia,
  pulse,
  arm: '',
  note: '',
});

describe('classifyBp (home measurement limits)', () => {
  it.each([
    [120, 80, 'normal'],
    [135, 80, 'high'],
    [130, 85, 'high'],
    [134, 84, 'normal'],
    [99, 70, 'low'],
    [110, 59, 'low'],
  ] as const)('%d/%d is %s', (sys, dia, expected) => {
    expect(classifyBp(sys, dia)).toBe(expected);
  });
});

describe('validation', () => {
  it('checks ranges and order', () => {
    expect(validateBp(120, 80)).toBe('ok');
    expect(validateBp(0, 80)).toBe('outOfRange');
    expect(validateBp(120, 200)).toBe('outOfRange');
    expect(validateBp(90, 95)).toBe('diastolicNotBelowSystolic');
  });

  it('normalises the pulse', () => {
    expect(normalizePulse(64.4)).toBe(64);
    expect(normalizePulse(0)).toBe('');
    expect(normalizePulse(400)).toBe('');
  });
});

describe('readings', () => {
  const list = sortedReadings({
    a: reading('2026-11-29', '19:30', 132, 86, 70),
    b: reading('2026-11-30', '07:10', 124, 79, 62),
    c: reading('2026-11-28', '', 140, 90),
    broken: reading('2026-11-27', '', 0, 0),
  });

  it('sorts and drops invalid readings', () => {
    expect(list.map((r) => r.id)).toEqual(['c', 'a', 'b']);
    expect(list[0]!.pulse).toBeNull();
  });

  it('averages, ignoring missing pulse values', () => {
    expect(averageReading(list)).toEqual({
      sys: (140 + 132 + 124) / 3,
      dia: (90 + 86 + 79) / 3,
      pulse: 66,
      count: 3,
    });
    expect(averageReading([])).toBeNull();
  });

  it('splits by time of day (readings without time are left out)', () => {
    const { morning, evening } = splitByDaytime(list);
    expect(morning.map((r) => r.id)).toEqual(['b']);
    expect(evening.map((r) => r.id)).toEqual(['a']);
  });

  it('counts readings at or above 135/85', () => {
    expect(countHigh(list)).toBe(2);
  });
});
