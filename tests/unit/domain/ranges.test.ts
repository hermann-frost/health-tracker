import { describe, expect, it } from 'vitest';
import { bucketize, resolveRange } from '../../../src/domain/ranges';

const TODAY = '2026-11-30';

describe('resolveRange', () => {
  it('resolves fixed ranges ending today', () => {
    expect(resolveRange({ key: '7' }, TODAY)).toEqual({ from: '2026-11-24', to: TODAY, days: 7 });
    expect(resolveRange({ key: '30' }, TODAY).days).toBe(30);
    expect(resolveRange({ key: '365' }, TODAY).from).toBe('2025-12-01');
  });

  it('starts "all" at the first day with data', () => {
    expect(resolveRange({ key: 'all' }, TODAY, ['2026-05-02', '2026-03-01', '']).from).toBe('2026-03-01');
    expect(resolveRange({ key: 'all' }, TODAY, []).days).toBe(30);
  });

  it('orders custom ranges', () => {
    expect(resolveRange({ key: 'custom', from: '2026-11-10', to: '2026-11-01' }, TODAY)).toEqual({
      from: '2026-11-01',
      to: '2026-11-10',
      days: 10,
    });
    expect(resolveRange({ key: 'custom' }, TODAY).days).toBe(30);
  });
});

describe('bucketize', () => {
  it('uses days up to 92 days', () => {
    const { unit, buckets } = bucketize('2026-11-24', TODAY);
    expect(unit).toBe('day');
    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toMatchObject({ key: '2026-11-24', days: ['2026-11-24'], label: '24.11.' });
  });

  it('uses weeks (Monday-based, clipped to the range) up to two years', () => {
    const { unit, buckets } = bucketize('2026-06-03', TODAY);
    expect(unit).toBe('week');
    expect(buckets[0]!.key).toBe('2026-06-01');
    expect(buckets[0]!.days[0]).toBe('2026-06-03');
    expect(buckets[0]!.days).toHaveLength(5);
    expect(buckets.at(-1)!.days).toEqual([TODAY]);
    expect(buckets.flatMap((b) => b.days)).toHaveLength(181);
  });

  it('uses months for longer ranges', () => {
    const { unit, buckets } = bucketize('2024-02-15', TODAY);
    expect(unit).toBe('month');
    expect(buckets[0]!.key).toBe('2024-02-01');
    expect(buckets[0]!.days[0]).toBe('2024-02-15');
    expect(buckets[0]!.days.at(-1)).toBe('2024-02-29');
    expect(buckets.at(-1)!.longLabel).toBe('November 2026');
  });
});
