import Link from "next/link";
import type { Metadata } from "next";
import { brand, paths } from "../site";
import { siteMetadata } from "../metadata";
import { labels } from "../labels";
import { Text } from "../text";
import { DemoBanner } from "./DemoBanner";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

/**
 * Metadata and page for a route that exists in the static export but is not
 * switched on for the active brand. Says nothing about which brand it is for.
 */
export function otherBrandMetadata(): Metadata {
  return siteMetadata(labels.otherBrandTitle, { noindex: true });
}

export function OtherBrandPage() {
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main-content" className="lp-main lp-narrow">
        <section className="lp-section lp-page-hero" aria-labelledby="lp-other-brand-title">
          <h1 id="lp-other-brand-title">{labels.otherBrandTitle}</h1>
          <p className="lp-lead">{labels.otherBrandText}</p>
          <div className="lp-actions">
            <Link className="lp-button lp-button-primary" href={paths.home}>{labels.backHome}</Link>
            <Link className="lp-button lp-button-secondary" href={paths.ask}><Text value={brand.copy.nav.ask} /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
