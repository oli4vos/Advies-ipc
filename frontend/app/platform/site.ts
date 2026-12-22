/**
 * Single entry point for all screens: the active rollout (one brand + its
 * domain packs), generated from /config by `npm run config`.
 *
 * Switch the whole site with one value:  LOPER_BRAND=<brand-id> npm run build
 * Screens import from here (or from ./text, ./theme, ./components) and never
 * from the generated file or /config directly.
 */
import { siteConfig } from "./generated/site-config";
import { formatMoney } from "./format";
import type { PriceBand, PriceBandId, RouteId, Topic } from "./types";

export { siteConfig };
export type { SiteConfig, DomainPack, BrandConfig, PlatformConfig, RouteId, PriceBandId } from "./types";

export const platform = siteConfig.platform;
export const brand = siteConfig.brand;
/** The brand's primary domain pack. */
export const domain = siteConfig.domain;
export const domains = siteConfig.domains;

/** A topic the customer can pick; the platform's "Ik weet het niet" is always last. */
export type TopicOption = Pick<Topic, "id" | "label" | "situation" | "description"> & { isUnknown: boolean };

export const unknownTopicId = platform.unknownTopic.id;

export const topics: TopicOption[] = [
  ...domain.topics.map(({ id, label, situation, description }) => ({ id, label, situation, description, isUnknown: false })),
  { ...platform.unknownTopic, isUnknown: true },
];

export function topicById(id: string | null | undefined): TopicOption | undefined {
  return topics.find((topic) => topic.id === id);
}

/** Full domain topic (with orientation, required facts, source) or undefined for "Ik weet het niet". */
export function domainTopic(id: string | null | undefined): Topic | undefined {
  return domain.topics.find((topic) => topic.id === id);
}

export const bandOrder: PriceBandId[] = ["LOW", "MEDIUM", "HIGH"];

export const priceBands: Array<PriceBand & { id: PriceBandId }> = bandOrder
  .filter((id) => domain.pricing.bands[id])
  .map((id) => ({ id, ...domain.pricing.bands[id] }));

/** Lowest band fee in cents. */
export const priceFrom = Math.min(...priceBands.map((band) => band.feeCents));

export function bandForFee(cents: number | null | undefined) {
  return priceBands.find((band) => band.feeCents === cents);
}

/** Money in the brand's locale and the domain's currency. */
export function money(cents: number): string {
  return formatMoney(cents, brand.locale, domain.pricing.currency);
}

export const routeIds: RouteId[] = ["FREE", "EXPERT", "OUT_OF_SCOPE"];

/** Internal paths (next/link applies the GitHub Pages basePath). */
export const paths = {
  home: "/",
  ask: "/vraag/",
  experts: "/experts/",
  workspace: "/werkruimte/",
  investors: "/investeerders/",
  howItWorks: "/#hoe-het-werkt",
  pricing: "/#prijzen",
  askTopic: (topicId: string) => `/vraag/?onderwerp=${encodeURIComponent(topicId)}`,
} as const;
