/** Page metadata from brand.seo (placeholders are stripped, never shown as markup). */
import type { Metadata } from "next";
import { brand } from "./site";
import { plainText } from "./text";

export function siteMetadata(pageTitle?: string): Metadata {
  const brandName = plainText(brand.name);
  const title = pageTitle ? `${plainText(pageTitle)} | ${brandName}` : plainText(brand.seo.title);
  const description = plainText(brand.seo.description);
  return {
    title,
    description,
    applicationName: brandName,
    openGraph: {
      title,
      description,
      siteName: brandName,
      locale: brand.locale.replace("-", "_"),
      type: "website",
    },
  };
}
