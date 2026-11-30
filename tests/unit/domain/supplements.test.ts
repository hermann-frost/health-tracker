import { describe, expect, it } from 'vitest';
import type { DayLog } from '../../../src/domain/nutrition';
import { isSuppTaken, normalizeSupps, toggleSupp } from '../../../src/domain/supplements';

const DAY = '2026-11-30';

describe('supplements', () => {
  it('are not taken on a day without marks', () => {
    expect(isSuppTaken(undefined, 'am')).toBe(false);
    expect(isSuppTaken({ supps: undefined }, 'pm')).toBe(false);
  });

  it('are marked and unmarked per time of day', () => {
    const morning = toggleSupp(undefined, DAY, 'am');
    expect(morning).toEqual({ date: DAY, entries: [], supps: ['am'] });
    expect(isSuppTaken(morning, 'am')).toBe(true);
    expect(isSuppTaken(morning, 'pm')).toBe(false);

    const both = toggleSupp(morning, DAY, 'pm');
    expect(both.supps).toEqual(['am', 'pm']);
    expect(toggleSupp(both, DAY, 'am').supps).toEqual(['pm']);
  });

  it('remove the list when nothing is marked any more', () => {
    const day = toggleSupp(toggleSupp(undefined, DAY, 'am'), DAY, 'am');
    expect(day).toEqual({ date: DAY, entries: [] });
    expect(day).not.toHaveProperty('supps');
  });

  it('keep the rest of the day', () => {
    const day: DayLog = {
      date: DAY,
      w: 750,
      entries: [
        {
          id: 'e1',
          t: 'f',
          ref: 'f1',
          name: 'Apfel',
          q: 150,
          u: 'g',
          per: { k: 0.54, f: 0, sf: 0, c: 0.11, s: 0.1, b: 0.02, p: 0, o: 1 },
          m: 'b',
        },
      ],
    };
    const marked = toggleSupp(day, DAY, 'pm');
    expect(marked).toEqual({ ...day, supps: ['pm'] });
    expect(day).not.toHaveProperty('supps'); // input unchanged
  });

  it('accept only known times, once each, morning first', () => {
    expect(normalizeSupps(['pm', 'x', 'am', 'pm', 1])).toEqual(['am', 'pm']);
    expect(normalizeSupps('am')).toEqual([]);
    expect(normalizeSupps(undefined)).toEqual([]);
  });
});
