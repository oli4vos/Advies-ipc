import Link from "next/link";
import type { ReactNode } from "react";
import { brand, paths } from "../site";
import { labels } from "../labels";
import { Text, isPlaceholder, plainText } from "../text";

/** Internal paths go through next/link (basePath); everything else is a plain anchor. */
function SmartLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("/")) return <Link href={href}>{children}</Link>;
  return <a href={href} rel="noreferrer">{children}</a>;
}

/** A config URL that is still a placeholder is shown as marked text, not as a link. */
function ConfigLink({ url, label }: { url: string; label: string }) {
  if (isPlaceholder(url)) {
    return (
      <span>
        {label} <Text value={url} />
      </span>
    );
  }
  return <SmartLink href={plainText(url)}>{label}</SmartLink>;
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
            <ConfigLink url={legal.termsUrl} label={labels.terms} />
            <ConfigLink url={legal.privacyUrl} label={labels.privacy} />
          </div>
        </div>
      </div>
    </footer>
  );
}
