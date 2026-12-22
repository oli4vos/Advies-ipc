import { brand } from "../site";
import { Text } from "../text";
import { SectionHead } from "./SectionHead";

export function Faq() {
  const copy = brand.copy.faq;
  return (
    <section className="lp-section" aria-labelledby="lp-faq-title">
      <SectionHead id="lp-faq-title" title={copy.title} />
      <div className="lp-faq">
        {copy.items.map((item) => (
          <details key={item.q}>
            <summary><Text value={item.q} /></summary>
            <p><Text value={item.a} /></p>
          </details>
        ))}
      </div>
    </section>
  );
}
