/**
 * Workaround for an iOS 26 WebKit bug in home-screen web apps: after the on-screen
 * keyboard closes, fixed elements (like the tab bar) stay shifted up. Briefly hiding and
 * showing the full-height containers forces WebKit to re-measure the viewport.
 */
const isTextField = (el: Element | null): boolean =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'file', 'submit'].includes(el.type));

export function installKeyboardFix(
  app: HTMLElement,
  sheet: HTMLElement,
  scrollers: () => HTMLElement[],
): void {
  const heal = () => {
    if (isTextField(document.activeElement)) return; // keyboard still open
    const panel = sheet.querySelector<HTMLElement>('.panel');
    const positions = scrollers().map((el) => [el, el.scrollTop] as const);
    if (panel) panel.style.animation = 'none'; // don't replay the sheet's slide-in
    app.style.display = 'none';
    if (!sheet.hidden) sheet.style.display = 'none';
    void app.offsetHeight; // force a synchronous reflow
    app.style.display = '';
    sheet.style.display = '';
    positions.forEach(([el, top]) => (el.scrollTop = top));
    window.scrollTo(0, 0);
  };
  document.addEventListener('focusout', (event) => {
    if (!isTextField(event.target as Element)) return;
    setTimeout(heal, 150);
    setTimeout(heal, 500);
  });
}
