// ============================================
// Shared UI Helpers
// ============================================

/** Escape HTML special characters */
export function esc(s: string | number | null | undefined): string {
  return (s == null ? "" : String(s)).replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c] ?? c;
  });
}

/** Format weight: grams -> "X.XXX" kg string */
export function kg(g: number | null | undefined): string {
  return g == null ? "\u2014" : (g / 1000).toFixed(3);
}

const currencyFormatters = new Map<string, Intl.NumberFormat>();

/** Format money for the current locale, with the currency code after the amount. */
export function formatMoney(v: number | null | undefined, currency: string): string {
  let formatter = currencyFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("ru-BY", {
      style: "currency",
      currency,
      currencyDisplay: "code",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    currencyFormatters.set(currency, formatter);
  }
  return formatter.format(v || 0);
}

/** Format BYN */
export function byn(v: number | null | undefined): string {
  return formatMoney(v, "BYN");
}

/** Format CNY */
export function cny(v: number | null | undefined): string {
  return formatMoney(v, "CNY");
}

/** ISO date string for "now" */
export function dateNow(): string {
  return new Date().toISOString();
}

/**
 * Russian pluralization in the i18n `t` style. Pass four pipe-separated forms:
 * zero | one | few | many. Put `{count}` into a form where the number should
 * appear; without it the form is returned as-is (handy for a bare noun).
 *
 * const forms = "нет предметов | {count} предмет | {count} предмета | {count} предметов";
 * t(forms, 0) // "нет предметов"
 * t(forms, 1) // "1 предмет"
 * t(forms, 3) // "3 предмета"
 * t(forms, 5) // "5 предметов"
 */
export function t(forms: string, count: number): string {
  const parts = forms.split("|").map((part) => part.trim());
  const n = Math.abs(count);
  const mod10 = n % 10;
  const mod100 = n % 100;
  let index = 3;
  if (n === 0) index = 0;
  else if (mod10 === 1 && mod100 !== 11) index = 1;
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) index = 2;
  const form = parts[index] ?? parts[parts.length - 1] ?? "";
  return form.split("{count}").join(String(count));
}
