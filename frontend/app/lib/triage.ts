/**
 * Route of a question for the static demo, which has no server.
 *
 * Mirrors `_route` in server/app/services/analysis.py and is never used in API
 * mode. Both run server/tests/data/triage_cases.json. All words come from the
 * domain pack; no import with a value, so the check script can load this file.
 */
import type { DomainPack, RouteId } from "../platform/types";

export type RouteOutcome = {
  route: RouteId;
  /** Empty for the expert route: the caller words that reason. */
  routeReason: string;
  referral: string | null;
  selfHelp: { label: string; url: string } | null;
};

type Rule = { keywords: string[]; alsoKeywords?: string[]; exceptKeywords?: string[] };

export function routeFor(
  { outOfScope, freeRoute, complexitySignals, complexityThresholds }: DomainPack["triage"],
  situation: string,
  question: string,
): RouteOutcome {
  const lowered = `${situation}\n${question}`.toLowerCase();
  const has = (words: string[], text = lowered) => words.some((word) => text.includes(word.toLowerCase()));
  const applies = ({ keywords, alsoKeywords = [], exceptKeywords = [] }: Rule) =>
    has(keywords) && (alsoKeywords.length === 0 || has(alsoKeywords)) && !has(exceptKeywords);

  // Out of scope always wins over the free route.
  const referred = outOfScope.find(applies);
  if (referred) {
    return { route: "OUT_OF_SCOPE", routeReason: referred.reason, referral: referred.referral, selfHelp: null };
  }
  // Only the lowest price band can be free: a short situation without complexity.
  const simple =
    situation.length <= complexityThresholds.mediumChars && !has(complexitySignals, situation.toLowerCase());
  const free = simple ? freeRoute.find(applies) : undefined;
  return free
    ? { route: "FREE", routeReason: free.reason, referral: null, selfHelp: free.selfHelp }
    : { route: "EXPERT", routeReason: "", referral: null, selfHelp: null };
}
