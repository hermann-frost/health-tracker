import { describe, expect, it } from 'vitest';
import { isKeyboardOpen, viewportVariables } from '../../../src/platform/viewportFit';

describe('fitting sheets to the visible area', () => {
  it('publishes the visible area as CSS variables in whole pixels', () => {
    expect(viewportVariables({ offsetTop: 120.4, height: 402.6 })).toEqual({
      '--vv-top': '120px',
      '--vv-height': '403px',
    });
  });

  it('never uses negative values (iOS overscroll)', () => {
    expect(viewportVariables({ offsetTop: -30, height: 700 })['--vv-top']).toBe('0px');
  });

  it('detects the on-screen keyboard by the height the visible area lost', () => {
    expect(isKeyboardOpen({ offsetTop: 0, height: 852 }, 852)).toBe(false);
    expect(isKeyboardOpen({ offsetTop: 0, height: 800 }, 852)).toBe(false); // e.g. Safari toolbar
    expect(isKeyboardOpen({ offsetTop: 0, height: 516 }, 852)).toBe(true);
  });
});
