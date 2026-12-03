import { html, type SafeHtml } from '../../core/html';
import { parseStepsText } from '../../domain/steps';
import { readClipboardText } from '../../platform/share';
import { sheetHeader } from '../components';
import { STEPS_SHORTCUT_NAME } from '../labels';
import { importSteps } from '../shared';
import type { AppContext, Sheet } from '../types';
import { StepsImportSheet } from './StepsImportSheet';

/**
 * Opened with "Schritte holen" (and again if iOS reloads the app on return): takes the step counts
 * the Shortcut copied from the clipboard. iOS lets web apps read the clipboard only after a tap,
 * hence the button.
 */
export class StepsPasteSheet implements Sheet {
  private nothingFound = false;

  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const body = this.nothingFound
      ? html`<p class="hint">In der Zwischenablage waren keine Schritte. Ist der Kurzbefehl „${STEPS_SHORTCUT_NAME}“ eingerichtet? Die Anleitung steht unter Schritte.</p><div class="acts"><button class="btn" data-act="stepsHelp">Zur Anleitung</button><button class="btn" data-act="pasteManually">Text selbst einfügen</button></div>`
      : html`<p class="hint">Der Kurzbefehl „${STEPS_SHORTCUT_NAME}“ kopiert deine Schritte. Wenn du zurück bist, tippe auf Einsetzen und bestätige, falls iOS nachfragt.</p><button class="btn pri wide" data-act="pasteSteps">Einsetzen</button>`;
    return html`${sheetHeader('Schritte einsetzen')}${body}`;
  }

  handleAction(action: string): boolean {
    const { ctx } = this;
    switch (action) {
      case 'pasteSteps':
        // Read right away: iOS only allows it while handling the tap.
        void readClipboardText().then((text) => {
          const rows = parseStepsText(text, ctx.today());
          if (!rows.length) {
            this.nothingFound = true;
            ctx.sheets.redraw();
            return;
          }
          ctx.sheets.close();
          importSteps(ctx, rows);
        });
        return true;
      case 'pasteManually':
        ctx.sheets.open(new StepsImportSheet(ctx, ''), 'pt');
        return true;
      case 'stepsHelp':
        ctx.sheets.close();
        ctx.navigate('steps');
        document.querySelector<HTMLDetailsElement>('details.help')?.setAttribute('open', '');
        document.querySelector('details.help')?.scrollIntoView({ block: 'start' });
        return true;
      default:
        return false;
    }
  }
}
