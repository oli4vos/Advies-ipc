/**
 * Brand theme -> CSS custom properties, applied on <html>.
 *
 * The names match the variables already used by app/globals.css, so the
 * legacy workspace re-themes together with the public site.
 */
import type { CSSProperties } from "react";
import { brand } from "./site";
import type { BrandConfig } from "./types";

export function themeVariables(theme: BrandConfig["theme"] = brand.theme): Record<string, string> {
  const { colors } = theme;
  return {
    "--ink": colors.ink,
    "--muted": colors.muted,
    "--line": colors.line,
    "--paper": colors.paper,
    "--card": colors.card,
    "--accent": colors.accent,
    "--green": colors.positive,
    "--positive": colors.positive,
    "--soft": colors.soft,
    "--font-heading": theme.fontHeading,
    "--font-body": theme.fontBody,
  };
}

export function themeStyle(theme?: BrandConfig["theme"]): CSSProperties {
  return themeVariables(theme) as CSSProperties;
}

/** html lang attribute from the brand locale ("nl-NL" -> "nl"). */
export const htmlLang = brand.locale.split("-")[0] || "nl";
