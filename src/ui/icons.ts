/** Inline SVG icons (static, trusted markup). */
import { raw, type SafeHtml } from '../core/html';

function icon(paths: string, size = 22): SafeHtml {
  return raw(
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`,
  );
}

export const ICONS = {
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  minus: icon('<path d="M5 12h14"/>'),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: icon('<path d="M15 5l-7 7 7 7"/>'),
  next: icon('<path d="M9 5l7 7-7 7"/>'),
  gear: icon(
    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M5.5 18.5l1.9-1.9M16.6 7.4l1.9-1.9"/>',
  ),
  share: icon('<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v6h14v-6"/>', 18),
  paste: icon('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5h6M9 11h6M9 15h4"/>', 18),
} as const;

export const TAB_ICONS = {
  home: icon(
    '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    24,
  ),
  nut: icon(
    '<path d="M12 8c-1.6-1.3-5.6-1.6-6.6 2.2C4.3 14.3 7 20 9.6 20c1.1 0 1.4-.6 2.4-.6s1.3.6 2.4.6c2.6 0 5.3-5.7 4.2-9.8C17.6 6.4 13.6 6.7 12 8z"/><path d="M12 8c0-2.2 1-3.8 3.2-4.5"/>',
    24,
  ),
  steps: icon(
    '<path d="M8.5 3.5c-1.9 0-3 2.4-3 4.9 0 2.1.9 3.6 2.6 3.6 1.8 0 2.8-1.6 2.8-3.9 0-2.4-.7-4.6-2.4-4.6z"/><path d="M5.6 14.5h4.8v1.8a2.4 2.4 0 0 1-4.8 0z"/><path d="M15.5 7.5c1.9 0 3 2.4 3 4.9 0 2.1-.9 3.6-2.6 3.6-1.8 0-2.8-1.6-2.8-3.9 0-2.4.7-4.6 2.4-4.6z"/><path d="M13.6 18.5h4.8v.3a2.4 2.4 0 0 1-4.8 0z"/>',
    24,
  ),
  sport: icon('<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>', 24),
  body: icon(
    '<path d="M12 20s-7.5-4.6-7.5-10.4A4.1 4.1 0 0 1 12 7.3a4.1 4.1 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20z"/><path d="M7.5 12.5h2.6l1.2-2.2 1.8 4 1.2-1.8h2.2"/>',
    24,
  ),
} as const;
