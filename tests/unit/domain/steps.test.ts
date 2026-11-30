import { describe, expect, it } from 'vitest';
import { bucketAverage, parseStepsText, stepsPayloadFromHash, stepsStats } from '../../../src/domain/steps';

const TODAY = '2026-11-30';

describe('parseStepsText', () => {
  it('reads the format of the iOS Shortcut URL', () => {
    expect(parseStepsText('2026-11-30_8421;2026-11-29_10203', TODAY)).toEqual([
      ['2026-11-30', 8421],
      ['2026-11-29', 10203],
    ]);
  });

  it('reads the whole link of the Shortcut, e.g. pasted from the clipboard', () => {
    const link = 'webapp://hermann-frost.github.io/health-tracker/#steps=2026-11-30_8.421';
    expect(parseStepsText(link, TODAY)).toEqual([['2026-11-30', 8421]]);
  });

  it('reads German dates, times and thousands separators', () => {
    const text = '28.11.2026, 00:00 8.432\n27.11.26 12,011\n26.11.2026 00:00:00 5 001';
    expect(parseStepsText(text, TODAY)).toEqual([
      ['2026-11-28', 8432],
      ['2026-11-27', 12011],
      ['2026-11-26', 5001],
    ]);
  });

  it('keeps the last value per day and sorts newest first', () => {
    expect(parseStepsText('2026-11-01 100\n2026-11-03 300\n2026-11-01 150', TODAY)).toEqual([
      ['2026-11-03', 300],
      ['2026-11-01', 150],
    ]);
  });

  it('ignores future days, garbage and implausible values', () => {
    expect(parseStepsText('2026-12-01 5000\nhello\n2026-11-29\n2026-11-28 999999', TODAY)).toEqual([]);
    expect(parseStepsText('', TODAY)).toEqual([]);
  });

  it('rounds decimal step counts', () => {
    expect(parseStepsText('2026-11-30 8421,6', TODAY)).toEqual([['2026-11-30', 8422]]);
  });
});

describe('stepsPayloadFromHash', () => {
  it('extracts and decodes the payload', () => {
    expect(stepsPayloadFromHash('#steps=2026-11-30_8421%3B2026-11-29_1')).toBe(
      '2026-11-30_8421;2026-11-29_1',
    );
    expect(stepsPayloadFromHash('#steps=a+b')).toBe('a b');
  });

  it('returns null for other hashes and keeps undecodable text', () => {
    expect(stepsPayloadFromHash('')).toBeNull();
    expect(stepsPayloadFromHash('#other=1')).toBeNull();
    expect(stepsPayloadFromHash('#steps=%E0%A4%A')).toBe('%E0%A4%A');
  });
});

describe('stepsStats', () => {
  const steps = { '2026-11-27': 12011, '2026-11-28': 6400, '2026-11-30': 8421 };
  const days = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];

  it('computes totals over logged days only', () => {
    const stats = stepsStats(steps, days, 8000);
    expect(stats.loggedDays).toEqual(['2026-11-27', '2026-11-28', '2026-11-30']);
    expect(stats.total).toBe(26832);
    expect(stats.average).toBe(8944);
    expect(stats.bestDay).toBe('2026-11-27');
    expect(stats.bestValue).toBe(12011);
    expect(stats.goalDays).toBe(2);
  });

  it('handles an empty range', () => {
    expect(stepsStats({}, days, 8000)).toMatchObject({ total: 0, average: 0, bestDay: null, goalDays: 0 });
  });

  it('averages a bucket over logged days', () => {
    expect(bucketAverage(steps, { days })).toBe(8944);
    expect(bucketAverage(steps, { days: ['2026-11-29'] })).toBe(0);
  });
});
