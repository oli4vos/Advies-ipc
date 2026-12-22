import Link from "next/link";
import { brand, domain, paths } from "../site";
import { labels } from "../labels";
import { Text, TodoNote } from "../text";
import { SectionHead } from "./SectionHead";

/** Expert admission from the domain pack. `teaser` links to the full experts page. */
export function ExpertAdmission({ variant = "full" }: { variant?: "teaser" | "full" }) {
  const copy = brand.copy.experts;
  const admission = domain.expertAdmission;

  if (variant === "teaser") {
    return (
      <section className="lp-section lp-experts-teaser" aria-labelledby="lp-experts-teaser-title">
        <div>
          <SectionHead id="lp-experts-teaser-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
          <Link className="lp-button lp-button-secondary" href={paths.experts}>{labels.expertsMore} →</Link>
        </div>
        <ul className="lp-requirements lp-requirements-compact">
          {admission.requirements.filter((item) => item.mandatory).map((item) => (
            <li key={item.id}><Text value={item.label} /></li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <>
      <section className="lp-section" aria-labelledby="lp-admission-title">
        <SectionHead id="lp-admission-title" title={labels.admissionTitle} lead={admission.summary} />
        <TodoNote note={domain._todo} />
        <ul className="lp-requirements">
          {admission.requirements.map((item) => (
            <li key={item.id} className="lp-requirement">
              <span className={`lp-pill ${item.mandatory ? "lp-pill-strong" : ""}`}>
                {item.mandatory ? labels.mandatory : labels.optional}
              </span>
              <div>
                <strong><Text value={item.label} /></strong>
                <p><Text value={item.evidence} /></p>
              </div>
            </li>
          ))}
        </ul>
        <p className="lp-footnote">{labels.reverification(admission.reverificationMonths)}</p>
      </section>
      {domain.regulatory.length > 0 && (
        <section className="lp-section" aria-labelledby="lp-regulatory-title">
          <SectionHead id="lp-regulatory-title" title={labels.regulatoryTitle} />
          <ul className="lp-trust">
            {domain.regulatory.map((item) => (
              <li key={item.id}>
                <span className="lp-trust-mark" aria-hidden="true" />
                <div>
                  <strong><Text value={item.label} /></strong>
                  <p><Text value={item.rule} /></p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
