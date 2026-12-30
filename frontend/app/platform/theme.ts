/**
 * Brand theme -> CSS custom properties, applied on <html>.
 *
 * The names match the variables already used by app/globals.css, so the
 * legacy workspace re-themes together with the public site.
 */
import type { CSSProperties } from "react";
import { brand, siteConfig } from "./site";

const { theme } = brand;
const { textColors } = siteConfig;

export function themeStyle(): CSSProperties {
  const { colors } = theme;
  return {
    "--ink": colors.ink,
    // Only used for text, so the readable version replaces the brand colour.
    "--muted": textColors.muted,
    "--line": colors.line,
    "--paper": colors.paper,
    "--card": colors.card,
    // Lines, marks and large headings; small text uses --accent-text.
    "--accent": colors.accent,
    "--accent-text": textColors.accent,
    "--green": textColors.positive,
    "--positive": textColors.positive,
    "--soft": colors.soft,
    "--font-heading": theme.fontHeading,
    "--font-body": theme.fontBody,
  } as CSSProperties;
}

/** html lang attribute from the brand locale ("nl-NL" -> "nl"). */
export const htmlLang = brand.locale.split("-")[0] || "nl";
