import { brand } from "../site";
import { Text } from "../text";
import { SectionHead } from "./SectionHead";

export function HowItWorks({ id = "hoe-het-werkt" }: { id?: string }) {
  const copy = brand.copy.howItWorks;
  return (
    <section className="lp-section lp-anchor" id={id} aria-labelledby="lp-how-title">
      <SectionHead id="lp-how-title" eyebrow={copy.eyebrow} title={copy.title} />
      <ol className="lp-steps">
        {copy.steps.map((step, index) => (
          <li key={step.title} className="lp-step">
            <span className="lp-step-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <h3><Text value={step.title} /></h3>
            <p><Text value={step.text} /></p>
          </li>
        ))}
      </ol>
    </section>
  );
}
