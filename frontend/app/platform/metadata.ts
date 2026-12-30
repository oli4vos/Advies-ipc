/** Page metadata from brand.seo (placeholders are stripped, never shown as markup). */
import type { Metadata } from "next";
import { brand } from "./site";
import { plainText } from "./text";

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
