import Link from "next/link";
import type { ReactNode } from "react";
import { brand, paths, platform } from "../site";
import type { PolicyId } from "../types";
import { labels } from "../labels";
import { Placeholder, Text, isPlaceholder, plainText } from "../text";

/** Internal paths go through next/link (basePath); everything else is a plain anchor. */
function SmartLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("/")) return <Link href={href}>{children}</Link>;
  return <a href={href} rel="noreferrer">{children}</a>;
}

/** Brand URL that replaces the platform's concept page once it is filled in. */
const policyUrls: Partial<Record<PolicyId, string>> = {
  privacy: brand.legal.privacyUrl,
  voorwaarden: brand.legal.termsUrl,
};

/** Unfinished brand URL: link to the concept page and keep the gap visible. */
function PolicyLink({ id, label }: { id: PolicyId; label: string }) {
  const url = policyUrls[id];
  if (url && !isPlaceholder(url)) return <SmartLink href={plainText(url)}><Text value={label} /></SmartLink>;
  return (
    <span>
      <Link href={paths.policy(id)}><Text value={label} /></Link>
      {url && <> <Placeholder>{labels.concept}</Placeholder></>}
    </span>
  );
}

export function SiteFooter() {
  const { legal, links, copy } = brand;
  const { nav } = copy;
  return (
    <footer className="lp-footer">
      <div className="lp-footer-inner">
        <div className="lp-footer-brand">
          <span className="lp-brand-mark" aria-hidden="true">{brand.logoMark}</span>
          <div>
            <strong><Text value={brand.name} /></strong>
            <p><Text value={copy.footer.tagline} /></p>
          </div>
        </div>
        <p className="lp-footer-statement"><Text value={legal.intermediaryStatement} /></p>
        <div className="lp-footer-cols">
          <div className="lp-footer-col">
            <strong>{labels.footerPages}</strong>
            <Link href={paths.ask}><Text value={nav.ask} /></Link>
            <Link href={paths.howItWorks}><Text value={nav.howItWorks} /></Link>
            <Link href={paths.pricing}><Text value={nav.pricing} /></Link>
            <Link href={paths.experts}><Text value={nav.experts} /></Link>
            {links.workspace && <Link href={paths.workspace}><Text value={nav.workspace} /></Link>}
            {links.investors && <Link href={paths.investors}>{labels.investors}</Link>}
          </div>
          {links.partners.length > 0 && (
            <div className="lp-footer-col">
              <strong>{labels.footerPartners}</strong>
              {links.partners.map((partner) => (
                <SmartLink key={partner.href} href={partner.href}>
                  <Text value={partner.label} />
                </SmartLink>
              ))}
            </div>
          )}
          <div className="lp-footer-col">
            <strong>{labels.footerLegal}</strong>
            <span><Text value={legal.entityName} /></span>
            <span>
              {labels.kvk} <Text value={legal.kvk} />
            </span>
            {platform.policies.map((policy) => (
              <PolicyLink key={policy.id} id={policy.id} label={policy.label} />
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
