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
const siteConfig = { platform: publicPlatform, brand, domain, domains, demo };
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
