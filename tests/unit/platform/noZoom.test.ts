import { describe, expect, it } from 'vitest';
import { disablePageZoom } from '../../../src/platform/noZoom';

describe('disablePageZoom', () => {
  it('cancels the pinch gestures of iOS', () => {
    const target = new EventTarget();
    disablePageZoom(target as unknown as Document);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      const event = new Event(type, { cancelable: true });
      target.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
  });

  it('leaves other events alone', () => {
    const target = new EventTarget();
    disablePageZoom(target as unknown as Document);
    const event = new Event('touchstart', { cancelable: true });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
