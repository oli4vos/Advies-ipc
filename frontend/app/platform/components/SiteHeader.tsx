import Link from "next/link";
import { brand, paths } from "../site";
import { labels } from "../labels";
import { Text, plainText } from "../text";

export function SiteHeader() {
  const { nav } = brand.copy;
  return (
    <header className="lp-header">
      <div className="lp-header-inner">
        <Link className="lp-brand" href={paths.home} aria-label={`${plainText(brand.name)} — ${labels.homeAria}`}>
          <span className="lp-brand-mark" aria-hidden="true">{brand.logoMark}</span>
          <span className="lp-brand-name"><Text value={brand.name} /></span>
        </Link>
        <nav className="lp-nav" aria-label={labels.mainNav}>
          <Link href={paths.howItWorks}><Text value={nav.howItWorks} /></Link>
          <Link href={paths.pricing}><Text value={nav.pricing} /></Link>
          <Link href={paths.experts}><Text value={nav.experts} /></Link>
          {brand.links.workspace && <Link href={paths.workspace}><Text value={nav.workspace} /></Link>}
        </nav>
        <Link className="lp-button lp-button-primary lp-header-cta" href={paths.ask}>
          <Text value={nav.ask} />
        </Link>
      </div>
    </header>
  );
}
