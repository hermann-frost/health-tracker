import { html } from '../core/html';

/** Short status message at the bottom, optionally with "Rückgängig" (undo). */
export class Toast {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private undoAction: (() => void) | null = null;

  constructor(private readonly element: HTMLElement) {}

  show(message: string, undo?: () => void): void {
    this.element.innerHTML =
      html`<span>${message}</span>${undo ? html`<button data-act="undo">Rückgängig</button>` : ''}`.value;
    this.element.hidden = false;
    this.undoAction = undo ?? null;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), undo ? 5000 : 2600);
  }

  /** Runs the pending undo action (if any) and hides the message. */
  undo(): void {
    const action = this.undoAction;
    this.hide();
    action?.();
  }

  hide(): void {
    this.element.hidden = true;
    this.undoAction = null;
  }
}
