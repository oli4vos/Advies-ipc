import type { ReviewInput } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { siteConfig } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { TEXT_LIMITS } from "../lib/limits";
import { LimitedTextarea } from "../platform/components/LimitedTextarea";
import { InformationAnswers } from "./InformationRequests";
import { ActionButton, ExampleButton, Icon } from "./parts";

const copy = workspaceLabels.review;
const { examples } = siteConfig.demo;

/** Same minimum as the server's answer contract: punctuation alone is not an answer. */
const MIN_SECTION_LETTERS = 2;
const isFilled = (text = "") => (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= MIN_SECTION_LETTERS;

/** Unsent review. The page keeps it, so it survives a look at the case itself. */
export type ReviewDraft = { sections: Record<string, string>; notes: string; checks: boolean[]; verdict: string };

export const emptyReview: ReviewDraft = { sections: {}, notes: "", checks: copy.checks.map(() => false), verdict: "" };

export function Review({
  item,
  busy,
  draft,
  setDraft,
  back,
  submit,
}: {
  item: CaseItem;
  busy: boolean;
  draft: ReviewDraft;
  setDraft: (draft: ReviewDraft) => void;
  back: () => void;
  submit: (input: ReviewInput) => void;
}) {
  const { sections, notes, checks, verdict } = draft;
  const change = (part: Partial<ReviewDraft>) => setDraft({ ...draft, ...part });

  const openSections = item.answerTemplate.filter(({ id }) => !isFilled(sections[id])).length;
  const assessed = checks.every(Boolean) && Boolean(verdict) && notes.trim().length >= copy.minNotes;
  const canSubmit = item.answerTemplate.length > 0 && openSections === 0 && assessed;

  // A section without an example stays empty, so the expert has to fill it in.
  const fillExample = () =>
    change({
      sections: Object.fromEntries(
        item.answerTemplate.map(({ id }) => [id, examples.reviewSections[id] ?? sections[id] ?? ""]),
      ),
      notes: examples.reviewNotes,
      verdict: "PARTIALLY_CORRECT",
      checks: copy.checks.map(() => true),
    });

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
            <div className="pane-head"><span>{copy.caseTitle}</span></div>
            <p><strong>{item.customerQuestion}</strong></p>
            {item.facts.map((fact, index) => <p key={index}>{fact}</p>)}
            <InformationAnswers item={item} />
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
                  onClick={() => change({ verdict: value })}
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
              <p>{item.externalAi}</p>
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
                <LimitedTextarea
                  id={`section-${id}`}
                  max={TEXT_LIMITS.answerSection}
                  aria-describedby={`section-${id}-help`}
                  required
                  rows={3}
                  value={sections[id] ?? ""}
                  onChange={(event) => change({ sections: { ...sections, [id]: event.target.value } })}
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
                  onChange={() => change({ checks: checks.map((value, i) => (i === index ? !value : value)) })}
                />
                {label}
              </label>
            ))}
            <label className="review-notes" htmlFor="review-notes">{copy.notes}</label>
            <LimitedTextarea
              id="review-notes"
              rows={4}
              max={TEXT_LIMITS.reviewNotes}
              value={notes}
              onChange={(event) => change({ notes: event.target.value })}
              placeholder={copy.notesPlaceholder}
            />
            <ActionButton
              className="button primary full"
              busy={busy}
              disabled={!canSubmit}
              aria-describedby="review-blocked"
              onClick={send}
            >
              {copy.submit} <Icon n="check" />
            </ActionButton>
            <small className="review-blocked" id="review-blocked" role="status">
              {!canSubmit && (openSections > 0 ? copy.openSections(openSections) : copy.blocked)}
            </small>
          </div>
        </aside>
      </div>
    </section>
  );
}
