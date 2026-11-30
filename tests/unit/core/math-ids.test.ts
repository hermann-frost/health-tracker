import { describe, expect, it } from 'vitest';
import { isValidId, newId } from '../../../src/core/ids';
import { average, clamp, niceTicks, sum } from '../../../src/core/math';

describe('niceTicks', () => {
  it('covers the range with 1/2/5 steps', () => {
    expect(niceTicks(0, 9500, 4)).toEqual([0, 2000, 4000, 6000, 8000, 10000]);
    expect(niceTicks(81.2, 84.9, 4)).toEqual([81, 82, 83, 84, 85]);
    expect(niceTicks(0, 0.9, 3)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(niceTicks(0, 1.4, 3)).toEqual([0, 0.5, 1, 1.5]);
  });

  it('handles empty or inverted ranges', () => {
    const ticks = niceTicks(5, 5, 4);
    expect(ticks[0]).toBeLessThanOrEqual(5);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(6);
  });
});

describe('math helpers', () => {
  it('clamps, sums and averages', () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(sum([1, 2, 3])).toBe(6);
    expect(average([])).toBe(0);
    expect(average([2, 4])).toBe(3);
  });
});

describe('ids', () => {
  it('creates unique, valid ids with a prefix', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId('f')));
    expect(ids.size).toBe(500);
    for (const id of ids) {
      expect(id.startsWith('f')).toBe(true);
      expect(isValidId(id)).toBe(true);
    }
  });

  it.each(['', '.', '..', '__proto__', 'constructor', 'prototype', 'a/b', 'a b', '<x>', 'x'.repeat(121), 42])(
    'rejects %j',
    (id) => {
      expect(isValidId(id)).toBe(false);
    },
  );
});
