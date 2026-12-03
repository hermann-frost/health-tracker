import { describe, expect, it } from 'vitest';
import { stepsImportSummary } from '../../../src/ui/text';

describe('stepsImportSummary', () => {
  it('names today when it was imported', () => {
    expect(
      stepsImportSummary(
        [
          ['2026-11-30', 8421],
          ['2026-11-29', 10203],
        ],
        '2026-11-30',
      ),
    ).toBe('2 Tage übernommen · heute 8.421');
  });

  it('names the newest day otherwise (e.g. just after midnight)', () => {
    expect(stepsImportSummary([['2026-11-30', 3923]], '2026-12-01')).toBe('1 Tag übernommen · 30.11. 3.923');
  });

  it('handles an empty import', () => {
    expect(stepsImportSummary([], '2026-12-01')).toBe('Keine Schritte gefunden');
  });
});
