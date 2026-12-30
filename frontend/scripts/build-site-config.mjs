#!/usr/bin/env node
/**
 * Rode-loper generator: /config  ->  app/platform/generated/site-config.ts
 *
 * One value selects the whole public site:
 *   LOPER_BRAND=<brand-id>   (default: platform.defaultBrand in config/platform.json)
 *
 * Usage:
 *   node scripts/build-site-config.mjs            write the generated config + summary
 *   node scripts/build-site-config.mjs --report   list every open placeholder with its JSON path
 *
 * Plain Node, no dependencies. The generated TypeScript is typed against
 * app/platform/types.ts, so `tsc` validates the JSON shape against the contract.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configDir = resolve(frontendDir, "..", "config");
const outFile = join(frontendDir, "app", "platform", "generated", "site-config.ts");
const reportMode = process.argv.includes("--report");

function fail(message) {
  console.error(`\n[loper:config] FOUT: ${message}\n`);
  process.exit(1);
}

function readJson(file, what) {
  if (!existsSync(file)) fail(`${what} ontbreekt: ${relative(process.cwd(), file)}`);
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${what} is geen geldige JSON (${relative(process.cwd(), file)}): ${error.message}`);
  }
}

/** Collect "TODO:"-strings and `_todo` keys with their JSON path. */
function findPlaceholders(value, prefix, path, out) {
  if (typeof value === "string") {
    if (value.startsWith(prefix)) out.push({ path, value });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => findPlaceholders(item, prefix, `${path}[${index}]`, out));
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "_todo") out.push({ path: `${path}._todo`, value: String(child) });
      else findPlaceholders(child, prefix, `${path}.${key}`, out);
    }
  }
  return out;
}

const platform = readJson(join(configDir, "platform.json"), "Platformconfiguratie");
const brandId = (process.env.LOPER_BRAND || platform.defaultBrand || "").trim();
if (!brandId) fail("Geen merk gekozen: zet LOPER_BRAND of platform.defaultBrand.");

const brand = readJson(join(configDir, "brands", `${brandId}.json`), `Merkconfiguratie "${brandId}"`);
if (brand.id !== brandId) fail(`brands/${brandId}.json heeft id "${brand.id}"; bestandsnaam en id moeten gelijk zijn.`);
if (brand.status === "TEMPLATE") fail(`Merk "${brandId}" heeft status TEMPLATE. Vul het in en zet status op PARKED of ACTIVE.`);
if (!Array.isArray(brand.domains) || brand.domains.length === 0) fail(`Merk "${brandId}" noemt geen domeinen.`);
if (!brand.domains.includes(brand.primaryDomain)) {
  fail(`primaryDomain "${brand.primaryDomain}" van merk "${brandId}" staat niet in domains [${brand.domains.join(", ")}].`);
}

const domains = brand.domains.map((domainId) => {
  const domain = readJson(join(configDir, "domains", `${domainId}.json`), `Domeinpakket "${domainId}"`);
  if (domain.id !== domainId) fail(`domains/${domainId}.json heeft id "${domain.id}"; bestandsnaam en id moeten gelijk zijn.`);
  if (domain.status === "TEMPLATE") fail(`Domeinpakket "${domainId}" heeft status TEMPLATE en kan niet worden uitgerold.`);
  return domain;
});
// Primary domain first, so `domains[0] === domain`.
domains.sort((a, b) => (a.id === brand.primaryDomain ? -1 : b.id === brand.primaryDomain ? 1 : 0));
const domain = domains[0];

/** Fictional workspace content of the primary domain (config/demo/<domain>.json). */
const demo = readJson(join(configDir, "demo", `${domain.id}.json`), `Demo-inhoud voor domein "${domain.id}"`);
if (demo.id !== domain.id) fail(`demo/${domain.id}.json heeft id "${demo.id}"; bestandsnaam en id moeten gelijk zijn aan het domein.`);

/** WCAG AA for small text, with a little room for rounding in the browser. */
const MIN_CONTRAST = 4.6;

function rgb(hex, what) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) fail(`kleur ${what} van merk "${brand.id}" moet de vorm #rrggbb hebben, niet "${hex}".`);
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}
const toHex = (color) => `#${color.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
const mix = (color, share, other) => color.map((part, index) => part * share + other[index] * (1 - share));
const luminance = (color) => {
  const [r, g, b] = color.map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one, other) => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

/**
 * Text versions of the brand colours: the colour itself when small text in it
 * is readable on every light surface of the site, otherwise a darker shade.
 */
function textColors({ accent, muted, positive, paper, card, soft }) {
  const surface = { paper: rgb(paper, "paper"), card: rgb(card, "card"), soft: rgb(soft, "soft"), white: [255, 255, 255] };
  // Same tints as --warm and --tint in app/globals.css.
  const warm = mix(rgb(accent, "accent"), 0.11, surface.card);
  const tint = mix(rgb(positive, "positive"), 0.09, surface.card);
  const surfaces = [...Object.values(surface), warm, tint];
  const readable = (color, what) => {
    let shade = rgb(color, what);
    while (surfaces.some((background) => contrast(shade, background) < MIN_CONTRAST)) {
      if (luminance(shade) < 0.001) fail(`merk "${brand.id}" heeft een te donkere achtergrond voor leesbare tekst.`);
      shade = mix(shade, 0.97, [0, 0, 0]);
    }
    return toHex(shade);
  };
  return { accent: readable(accent, "accent"), muted: readable(muted, "muted"), positive: readable(positive, "positive") };
}

const prefix = platform.placeholderPrefix || "TODO:";
const placeholders = [
  ...findPlaceholders(platform, prefix, "platform", []).filter((item) => item.path !== "platform.placeholderPrefix"),
  ...findPlaceholders(brand, prefix, `brands/${brand.id}`, []),
  ...domains.flatMap((d) => findPlaceholders(d, prefix, `domains/${d.id}`, [])),
  ...findPlaceholders(demo, prefix, `demo/${demo.id}`, []),
];

if (reportMode) {
  console.log(`\nOpen placeholders voor merk "${brand.id}" (${domains.map((d) => `${d.id}@${d.version}`).join(", ")}):\n`);
  for (const item of placeholders) console.log(`  ${item.path}\n      ${item.value}`);
  console.log(`\n${placeholders.length} open placeholder(s). Vul ze in /config in.\n`);
  process.exit(0);
}

// Only the build uses defaultBrand; one brand never ships the name of another.
const { defaultBrand: _buildOnly, ...publicPlatform } = platform;
const siteConfig = { platform: publicPlatform, brand, domain, domains, demo, textColors: textColors(brand.theme.colors) };
const source = `// GENERATED — do not edit; source: /config
// Brand: ${brand.id} (${brand.status}) · domain: ${domain.id}@${domain.version} (${domain.status})
// Regenerate with \`npm run config\` (select another brand with LOPER_BRAND=<id>).
import type { SiteConfig } from "../types";

export const siteConfig: SiteConfig = ${JSON.stringify(siteConfig, null, 2)};

export const placeholderCount = ${placeholders.length};
`;

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, source);

console.log(
  `[loper:config] merk ${brand.id} (${brand.status}) · domein ${domain.id}@${domain.version} (${domain.status})` +
    ` · ${placeholders.length} open placeholder(s) — details: npm run placeholders`,
);
