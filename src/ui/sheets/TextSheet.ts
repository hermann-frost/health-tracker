import { html, type SafeHtml } from '../../core/html';
import { sheetHeader } from '../components';
import type { Sheet } from '../types';

/** Shows text to copy by hand (fallback when sharing is not available). */
export class TextSheet implements Sheet {
  constructor(
    private readonly title: string,
    private readonly text: string,
  ) {}

  render(): SafeHtml {
    return html`${sheetHeader(this.title)}<p class="hint">Markiere den Text und kopiere ihn.</p><textarea id="tx" class="mono" style="min-height:260px">${this.text}</textarea>`;
  }
}
