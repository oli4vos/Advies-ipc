/** Page metadata from brand.seo (placeholders are stripped, never shown as markup). */
import type { Metadata } from "next";
import { brand } from "./site";
import { plainText } from "./text";

const xmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const xml = (value: string) => value.replace(/[&<>"]/g, (character) => xmlEntities[character]);

/** Tab icon with the brand's letter and colours; inline, so there is no icon file to change per brand. */
function brandIcon(): string {
  const { ink, paper, accent } = brand.theme.colors;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    `<rect width="64" height="64" rx="14" fill="${xml(ink)}"/>` +
    `<text x="32" y="46" text-anchor="middle" font-family="Arial,sans-serif" font-size="40" font-weight="700" fill="${xml(paper)}">${xml(brand.logoMark)}</text>` +
    `<circle cx="53" cy="53" r="4" fill="${xml(accent)}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** `description` overrides the brand description for one page; `noindex` keeps it out of search engines. */
export function siteMetadata(
  pageTitle?: string,
  options: { description?: string; noindex?: boolean } = {},
): Metadata {
  const brandName = plainText(brand.name);
  const title = pageTitle ? `${plainText(pageTitle)} | ${brandName}` : plainText(brand.seo.title);
  const description = plainText(options.description || brand.seo.description);
  return {
    title,
    description,
    applicationName: brandName,
    icons: { icon: { url: brandIcon(), type: "image/svg+xml" } },
    ...(options.noindex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title,
      description,
      siteName: brandName,
      locale: brand.locale.replace("-", "_"),
      type: "website",
    },
  };
}
