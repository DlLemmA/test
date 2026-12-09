// Pre-rendered SVG strings for use in vanilla TS HTML generation
// These are the minimal icons needed in string templates

const icon = (d: string) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const iconHtml = {
  x: icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  scan: icon(
    '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 5h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M5 19H3a2 2 0 0 1-2-2v-2"/><line x1="7" x2="17" y1="12" y2="12"/><line x1="12" x2="12" y1="7" y2="17"/>',
  ),
  arrowRight: icon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  plus: icon('<path d="M5 12h14"/><path d="M12 5v14"/>'),
  check: icon('<polyline points="20 6 9 17 4 12"/>'),
} as const;

export type IconHtmlName = keyof typeof iconHtml;
