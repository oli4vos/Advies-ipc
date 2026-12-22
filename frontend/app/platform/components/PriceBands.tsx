import { brand, domain, money, priceBands } from "../site";
import { labels } from "../labels";
import { Text, TodoNote } from "../text";
import { SectionHead } from "./SectionHead";

export function PriceBands({ id = "prijzen" }: { id?: string }) {
  const copy = brand.copy.pricing;
  return (
    <section className="lp-section lp-anchor" id={id} aria-labelledby="lp-pricing-title">
      <SectionHead id="lp-pricing-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
      <TodoNote note={domain.pricing._todo} />
      <ul className="lp-bands">
        {priceBands.map((band) => (
          <li key={band.id} className="lp-band">
            <span className="lp-band-label"><Text value={band.label} /></span>
            <strong className="lp-band-fee">{money(band.feeCents)}</strong>
            <span className="lp-band-minutes">{labels.minutes(band.minutesMin, band.minutesMax)}</span>
          </li>
        ))}
      </ul>
      <p className="lp-footnote"><Text value={copy.footnote} /></p>
    </section>
  );
}
