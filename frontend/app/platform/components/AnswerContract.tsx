import { brand, domain, platform } from "../site";
import { labels } from "../labels";
import { Text } from "../text";
import { SectionHead } from "./SectionHead";

/** Fixed answer structure (platform) plus optional extra fields of the domain pack. */
export function AnswerContract() {
  const copy = brand.copy.answer;
  const extra = domain.answerTemplate.extraFields;
  return (
    <section className="lp-section lp-answer" aria-labelledby="lp-answer-title">
      <SectionHead id="lp-answer-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
      <div className={`lp-answer-card${extra.length > 0 ? " lp-answer-card-split" : ""}`}>
        <ol className="lp-answer-list">
          {platform.answerContract.map((field, index) => (
            <li key={field.id}>
              <span className="lp-answer-index" aria-hidden="true">{index + 1}</span>
              <div>
                <strong><Text value={field.label} /></strong>
                <p><Text value={field.help} /></p>
              </div>
            </li>
          ))}
        </ol>
        {extra.length > 0 && (
          <div className="lp-answer-extra">
            <p className="lp-eyebrow">{labels.answerExtraFields}</p>
            <ul>
              {extra.map((field) => (
                <li key={field.id}>
                  <strong><Text value={field.label} /></strong>
                  <p><Text value={field.help} /></p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
