import { useState } from "react";
import type { ReviewInput } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { siteConfig } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { ExampleButton, Icon } from "./parts";

const copy = workspaceLabels.review;
const { examples } = siteConfig.demo;

/** Same minimum as the server's answer contract. */
const MIN_SECTION_CHARS = 2;

export function Review({
  item,
  back,
  submit,
}: {
  item: CaseItem;
  back: () => void;
  submit: (input: ReviewInput) => void;
}) {
  const [sections, setSections] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [checks, setChecks] = useState<boolean[]>(copy.checks.map(() => false));
  const [verdict, setVerdict] = useState("");

  const openSections = item.answerTemplate.filter(({ id }) => (sections[id] ?? "").trim().length < MIN_SECTION_CHARS).length;
  const assessed = checks.every(Boolean) && Boolean(verdict) && notes.trim().length >= copy.minNotes;
  const canSubmit = item.answerTemplate.length > 0 && openSections === 0 && assessed;

  // A section without an example stays empty, so the expert has to fill it in.
  const fillExample = () => {
    setSections(
      Object.fromEntries(item.answerTemplate.map(({ id }) => [id, examples.reviewSections[id] ?? sections[id] ?? ""])),
    );
    setNotes(examples.reviewNotes);
    setVerdict("PARTIALLY_CORRECT");
    setChecks(copy.checks.map(() => true));
  };

  const send = () =>
    submit({
      answer_sections: Object.fromEntries(item.answerTemplate.map(({ id }) => [id, sections[id].trim()])),
      notes: notes.trim(),
      items: [{ dimension: copy.dimension, verdict, comment: notes.trim() }],
    });

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p>{copy.lead}</p>
        </div>
        <button className="text-button" onClick={back}>← {copy.back}</button>
      </div>
      <div className="review-grid">
        <div>
          <div className="example-callout review-example-callout">
            <div>
              <strong>{copy.exampleTitle}</strong>
              <span>{copy.exampleText}</span>
            </div>
            <ExampleButton onClick={fillExample} />
          </div>
          <div className="review-pane">
            <div className="pane-head">
              <span>{copy.aiTitle}</span>
              <em>{copy.aiTag}</em>
            </div>
            <p><Text value={item.aiAnswer} /></p>
            <div className="review-choice" role="group" aria-label={copy.verdictAria}>
              {copy.verdicts.map(([value, label]) => (
                <button
                  type="button"
                  className={verdict === value ? "active" : ""}
                  aria-pressed={verdict === value}
                  onClick={() => setVerdict(value)}
                  key={value}
                >
                  {verdict === value && <Icon n="check" />}{label}
                </button>
              ))}
            </div>
          </div>
          {item.externalAi && (
            <div className="review-pane external-pane">
              <div className="pane-head">
                <span>{copy.externalTitle}</span>
                <em>{copy.externalTag}</em>
              </div>
              <p>{item.anonymizedExternalAi || item.externalAi}</p>
              <small>{copy.externalNote}</small>
            </div>
          )}
          <fieldset className="answer-fields">
            <legend>{copy.answerTitle}</legend>
            <p className="muted">{copy.answerHelp}</p>
            {item.answerTemplate.map(({ id, label, help }) => (
              <div className="answer-field" key={id}>
                <label htmlFor={`section-${id}`}>{label}</label>
                <small id={`section-${id}-help`}>{help}</small>
                <textarea
                  id={`section-${id}`}
                  aria-describedby={`section-${id}-help`}
                  required
                  rows={3}
                  value={sections[id] ?? ""}
                  onChange={(event) => setSections((current) => ({ ...current, [id]: event.target.value }))}
                />
              </div>
            ))}
          </fieldset>
        </div>
        <aside className="review-side">
          <div className="summary-panel">
            <p className="eyebrow">{copy.checksTitle}</p>
            {copy.checks.map((label, index) => (
              <label className="check-row" key={label}>
                <input
                  type="checkbox"
                  checked={checks[index]}
                  onChange={() => setChecks((current) => current.map((value, i) => (i === index ? !value : value)))}
                />
                {label}
              </label>
            ))}
            <label className="review-notes" htmlFor="review-notes">{copy.notes}</label>
            <textarea
              id="review-notes"
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={copy.notesPlaceholder}
            />
            <button className="button primary full" disabled={!canSubmit} aria-describedby="review-blocked" onClick={send}>
              {copy.submit} <Icon n="check" />
            </button>
            <small className="review-blocked" id="review-blocked" role="status">
              {!canSubmit && (openSections > 0 ? copy.openSections(openSections) : copy.blocked)}
            </small>
          </div>
        </aside>
      </div>
    </section>
  );
}
