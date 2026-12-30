import type { Metadata } from "next";
import { OtherBrandPage, otherBrandMetadata } from "../platform/components";
import { labels } from "../platform/labels";
import { siteMetadata } from "../platform/metadata";
import { brand } from "../platform/site";
import { BusinessCase } from "./BusinessCase";

/** Only for a brand with `links.investors: true`; the case is written for that brand. */
export const metadata: Metadata = brand.links.investors
  ? siteMetadata(labels.investors, { description: labels.investorsDescription, noindex: true })
  : otherBrandMetadata();

export default function InvestorsPage() {
  if (!brand.links.investors) return <OtherBrandPage />;
  return (
    <main id="main-content">
      <BusinessCase standalone />
    </main>
  );
}
