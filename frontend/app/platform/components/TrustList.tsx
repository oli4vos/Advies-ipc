import { brand } from "../site";
import { Text } from "../text";
import { SectionHead } from "./SectionHead";

export function TrustList() {
  const copy = brand.copy.trust;
  return (
    <section className="lp-section" aria-labelledby="lp-trust-title">
      <SectionHead id="lp-trust-title" eyebrow={copy.eyebrow} title={copy.title} />
      <ul className="lp-trust">
        {copy.items.map((item) => (
          <li key={item.title}>
            <span className="lp-trust-mark" aria-hidden="true" />
            <div>
              <strong><Text value={item.title} /></strong>
              <p><Text value={item.text} /></p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
