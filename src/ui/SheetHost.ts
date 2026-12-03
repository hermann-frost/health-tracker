import type { Sheet } from './types';

/** Shows one bottom sheet at a time (dialog for entering and editing). */
export class SheetHost {
  private active: Sheet | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly content: HTMLElement,
    private readonly panel: HTMLElement,
  ) {}

  get current(): Sheet | null {
    return this.active;
  }

  get isOpen(): boolean {
    return this.active !== null;
  }

  contains(node: Node): boolean {
    return this.root.contains(node);
  }

  /** Opens a sheet (replacing the current one) and optionally focuses an input by id. */
  open(sheet: Sheet, focusId?: string): void {
    const wasOpen = this.isOpen;
    this.active = sheet;
    if (!wasOpen) this.panel.style.animation = '';
    this.panel.classList.toggle('tall', Boolean(sheet.tall));
    this.root.hidden = false;
    this.redraw(focusId);
  }

  /** Re-renders the current sheet. */
  redraw(focusId?: string): void {
    if (!this.active) return;
    this.content.innerHTML = this.active.render().value;
    if (focusId) {
      const field = document.getElementById(focusId);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.focus();
        field.select();
      }
    }
  }

  back(): void {
    if (this.active?.previous) this.open(this.active.previous);
    else this.close();
  }

  close(): void {
    this.active = null;
    this.root.hidden = true;
    this.content.innerHTML = '';
  }
}
