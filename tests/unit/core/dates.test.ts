import { describe, expect, it } from 'vitest';
import {
  addDays,
  currentTime,
  daysBetween,
  eachDay,
  fromDateKey,
  isDateKey,
  isTimeOfDay,
  labelDayMonth,
  labelFull,
  labelRelative,
  labelShort,
  timestampOf,
  toDateKey,
  todayKey,
  weekStart,
} from '../../../src/core/dates';

describe('date keys', () => {
  it('converts between Date and key in local time', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(fromDateKey('2026-11-30').getDate()).toBe(30);
    expect(todayKey(new Date(2026, 10, 30, 0, 1))).toBe('2026-11-30');
  });

  it('validates keys and times', () => {
    expect(isDateKey('2026-11-30')).toBe(true);
    expect(isDateKey('2026-1-3')).toBe(false);
    expect(isDateKey(20261130)).toBe(false);
    expect(isTimeOfDay('7:05')).toBe(true);
    expect(isTimeOfDay('07:5')).toBe(false);
  });

  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // DST starts in Europe/Berlin
    expect(addDays('2026-10-25', -1)).toBe('2026-10-24'); // DST ends
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('counts whole days, DST-safe', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-11-30', '2026-11-01')).toBe(-29);
  });

  it('lists every day of a range', () => {
    expect(eachDay('2026-11-28', '2026-12-01')).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ]);
    expect(eachDay('2026-12-01', '2026-11-30')).toEqual([]);
  });

  it('finds Monday of the week', () => {
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(weekStart('2026-12-02')).toBe('2026-11-30');
  });

  it('builds timestamps (noon without time)', () => {
    expect(new Date(timestampOf('2026-11-30', '07:45')).getHours()).toBe(7);
    expect(new Date(timestampOf('2026-11-30')).getHours()).toBe(12);
    expect(new Date(timestampOf('2026-11-30', 'garbage')).getHours()).toBe(12);
    expect(currentTime(new Date(2026, 10, 30, 9, 3))).toBe('09:03');
  });

  it('labels days in German', () => {
    expect(labelDayMonth('2026-11-28')).toBe('28.11.');
    expect(labelShort('2026-11-28')).toBe('Sa., 28.11.');
    expect(labelFull('2026-11-28')).toBe('Sa., 28.11.2026');
    expect(labelRelative('2026-11-30', '2026-11-30')).toBe('heute');
    expect(labelRelative('2026-11-29', '2026-11-30')).toBe('gestern');
    expect(labelRelative('2026-11-28', '2026-11-30')).toBe('Sa., 28.11.');
  });
});
