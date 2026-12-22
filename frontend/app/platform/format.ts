/** Number formatting helpers. Pure functions; no config access. */

/** Formats an amount in cents as currency, e.g. 9500 -> "€ 95" and 9550 -> "€ 95,50". */
export function formatMoney(cents: number, locale = "nl-NL", currency = "EUR"): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/** Euro formatting from cents (alias kept for readability at call sites). */
export const formatEuro = (cents: number, locale = "nl-NL") => formatMoney(cents, locale, "EUR");
