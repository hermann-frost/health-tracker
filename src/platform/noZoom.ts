/**
 * The app is laid out for the phone screen, so page zoom only gets in the way: a quick second
 * tap next to a button zooms in. Double-tap zoom is switched off in CSS (`touch-action:
 * manipulation`) and the viewport tag; iOS ignores `user-scalable=no` for pinching, so its pinch
 * gesture events are cancelled here. Scrolling and all taps keep working, and the zoom of the
 * iOS accessibility settings is not affected.
 */
const PINCH_EVENTS = ['gesturestart', 'gesturechange', 'gestureend'] as const;

export function disablePageZoom(target: Pick<Document, 'addEventListener'> = document): void {
  for (const type of PINCH_EVENTS) {
    target.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }
}
