import type { Metadata } from "next";
import { DemoBanner, ExpertAdmission, SiteFooter, SiteHeader } from "../platform/components";
import { labels } from "../platform/labels";
import { siteMetadata } from "../platform/metadata";
import { brand } from "../platform/site";
import { Text, TodoNote } from "../platform/text";

export const metadata: Metadata = siteMetadata(brand.copy.nav.experts);

export default function ExpertsPage() {
  const copy = brand.copy.experts;
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main-content" className="lp-main">
        <section className="lp-section lp-page-hero" aria-labelledby="lp-experts-title">
          <p className="lp-eyebrow"><Text value={copy.eyebrow} /></p>
          <h1 id="lp-experts-title"><Text value={copy.title} /></h1>
          <p className="lp-lead"><Text value={copy.lead} /></p>
          <div className="lp-actions">
            <a className="lp-button lp-button-primary" href="#aanmelden"><Text value={copy.cta} /></a>
          </div>
        </section>
        <ExpertAdmission variant="full" />
        <section className="lp-section lp-anchor" id="aanmelden" aria-labelledby="lp-signup-title">
          <h2 id="lp-signup-title"><Text value={copy.cta} /></h2>
          <TodoNote note={labels.expertSignupTodo} />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
