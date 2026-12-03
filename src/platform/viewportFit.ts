/**
 * Keeps bottom sheets above the on-screen keyboard.
 *
 * iOS does not shrink the page for the keyboard: fixed elements at the bottom end up behind it,
 * and a sheet that gets shorter while typing (fewer search results) slides down under it. The
 * visible area (the visual viewport) is therefore published as CSS variables, and the sheet is
 * laid out inside it: `--vv-top` (offset from the top of the page) and `--vv-height`.
 */
export interface ViewportBox {
  offsetTop: number;
  height: number;
}

/** Height difference from which the visible area counts as covered by the keyboard (px). */
const KEYBOARD_MIN_HEIGHT = 120;

export function isKeyboardOpen(box: ViewportBox, windowHeight: number): boolean {
  return windowHeight - box.height > KEYBOARD_MIN_HEIGHT;
}

export function viewportVariables(box: ViewportBox): Record<'--vv-top' | '--vv-height', string> {
  return {
    '--vv-top': `${Math.max(0, Math.round(box.offsetTop))}px`,
    '--vv-height': `${Math.max(0, Math.round(box.height))}px`,
  };
}

export function installViewportFit(
  root: HTMLElement,
  viewport: VisualViewport | null = window.visualViewport,
): void {
  if (!viewport) return;
  const update = () => {
    for (const [name, value] of Object.entries(viewportVariables(viewport)))
      root.style.setProperty(name, value);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}
