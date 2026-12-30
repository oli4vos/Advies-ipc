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

/** File size for people, e.g. "840 KB" or "2,4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
