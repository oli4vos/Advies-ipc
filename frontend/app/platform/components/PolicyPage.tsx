import Link from "next/link";
import type { Metadata } from "next";
import { platform, paths } from "../site";
import { siteMetadata } from "../metadata";
import type { Policy, PolicyId } from "../types";
import { labels } from "../labels";
import { Text } from "../text";
import { DemoBanner } from "./DemoBanner";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

function policyById(id: PolicyId): Policy {
  const policy = platform.policies.find((item) => item.id === id);
  if (!policy) throw new Error(`Beleidspagina "${id}" ontbreekt in config/platform.json.`);
  return policy;
}

export function policyMetadata(id: PolicyId): Metadata {
  const policy = policyById(id);
  return siteMetadata(policy.label, { description: policy.intro });
}

/** One layout for every policy page; the text comes from platform.policies. */
export function PolicyPage({ id }: { id: PolicyId }) {
  const policy = policyById(id);
  const others = platform.policies.filter((item) => item.id !== id);
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main-content" className="lp-main lp-narrow">
        <article className="lp-section lp-page-hero" aria-labelledby="lp-policy-title">
          <p className="lp-eyebrow"><Text value={policy.eyebrow} /></p>
          <h1 id="lp-policy-title"><Text value={policy.title} /></h1>
          <p className="lp-lead"><Text value={policy.intro} /></p>
          <p className="lp-policy-warning" role="note"><Text value={platform.policyWarning} /></p>
          <div className="lp-policy-sections">
            {policy.sections.map((section) => (
              <section key={section.title}>
                <h2><Text value={section.title} /></h2>
                <p><Text value={section.text} /></p>
              </section>
            ))}
          </div>
          <nav className="lp-policy-nav" aria-label={labels.policyNav}>
            {others.map((item) => (
              <Link key={item.id} href={paths.policy(item.id)}><Text value={item.label} /></Link>
            ))}
            <Link href={paths.home}>{labels.backHome}</Link>
          </nav>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
