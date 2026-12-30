import { Suspense } from "react";
import type { Metadata } from "next";
import { DemoBanner, SectionHead, SiteFooter, SiteHeader } from "../platform/components";
import { IntakeForm } from "../platform/components/IntakeForm";
import { siteMetadata } from "../platform/metadata";
import { brand } from "../platform/site";
import { IntakeFromQuery } from "./IntakeFromQuery";

export const metadata: Metadata = siteMetadata(brand.copy.intake.title);

export default function AskPage() {
  const copy = brand.copy.intake;
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main-content" className="lp-main lp-narrow">
        <section className="lp-section lp-intake" aria-labelledby="lp-intake-title">
          <SectionHead page id="lp-intake-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
          <Suspense fallback={<IntakeForm />}>
            <IntakeFromQuery />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
