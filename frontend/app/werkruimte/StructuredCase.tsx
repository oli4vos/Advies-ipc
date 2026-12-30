import { useState, type ReactNode } from "react";
import { findSensitiveData, isReadable, sensitiveKinds, visibleText } from "../lib/anonymisation";
import type { CaseItem, SharedTexts } from "../lib/case-model";
import { TEXT_LIMITS } from "../lib/limits";
import { LimitedTextarea } from "../platform/components/LimitedTextarea";
import { workspaceLabels } from "../platform/workspace-labels";
import { ActionButton, Icon } from "./parts";
import { RouteBlock } from "./RouteBlock";
import { isFreeRoute } from "./status";

const copy = workspaceLabels.structure;

function markFindings(text: string, findings: ReturnType<typeof findSensitiveData>): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;
  findings.forEach((finding, index) => {
    if (finding.index < cursor) return;
    parts.push(text.slice(cursor, finding.index));
    parts.push(<mark className="sensitive-mark" key={index}>{finding.value}</mark>);
    cursor = finding.index + finding.value.length;
  });
  return [...parts, text.slice(cursor)];
}

/** One text that specialists will read, with a warning for what looks recognisable. */
function SharedField({
  id,
  label,
  help,
  rows,
  max,
  required,
  value,
  onChange,
}: {
  id: string;
  label: string;
  help?: string;
  rows: number;
  max: number;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const findings = findSensitiveData(value);
  const empty = required && !isReadable(value);
  return (
    <div className="shared-field">
      <label htmlFor={id}>{label}</label>
      {help && <small id={`${id}-help`}>{help}</small>}
      <LimitedTextarea
        id={id}
        rows={rows}
        max={max}
        value={value}
        aria-describedby={help ? `${id}-help ${id}-check` : `${id}-check`}
        aria-invalid={empty || findings.length > 0 || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      <div id={`${id}-check`} role="status">
        {empty && <small className="review-blocked">{copy.emptyField}</small>}
        {findings.length > 0 && (
          <>
            <div className="privacy-warning">
              <b>{copy.findings(findings.length)}</b>
              <span>{[...new Set(findings.map((finding) => finding.label))].join(" · ")}</span>
            </div>
            <div className="privacy-preview-text">{markFindings(visibleText(value), findings)}</div>
          </>
        )}
      </div>
    </div>
  );
}

/** The customer checks every text that specialists will see before anyone else does. */
export function StructuredCase({
  item,
  busy,
  confirm,
  later,
}: {
  item: CaseItem;
  busy: boolean;
  confirm: (shared: SharedTexts) => void;
  later: () => void;
}) {
  const [approved, setApproved] = useState(false);
  const freeAnswers = item.intakeSummary.flatMap(({ id, label, value, free_text }) =>
    free_text && id ? [{ id, label, value }] : [],
  );
  // Fixed choices only; free text is shown below, where it can be corrected.
  const choices = item.intakeSummary.filter(({ free_text }) => !free_text);
  const [shared, setShared] = useState<SharedTexts>({
    text: item.anonymizedDescription || item.summary,
    question: item.customerQuestion,
    externalAi: item.externalAi ?? "",
    answers: Object.fromEntries(freeAnswers.map(({ id, value }) => [id, value])),
  });
  const change = (part: Partial<SharedTexts>) => {
    setShared((current) => ({ ...current, ...part }));
    setApproved(false);
  };
  const recognisable =
    sensitiveKinds([shared.text, shared.question, shared.externalAi, ...Object.values(shared.answers)]).length > 0;
  const ready = approved && !recognisable && isReadable(shared.text) && isReadable(shared.question);

  return (
    <section className="page narrow">
      <div className="page-head">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p>{copy.lead}</p>
        </div>
      </div>
      {isFreeRoute(item) && (
        <section className="structure-card structure-free">
          <h2>{copy.freeTitle}</h2>
          <RouteBlock item={item} />
        </section>
      )}
      <div className="structure-banner">
        <Icon n="check" />
        <div>
          <strong>{copy.bannerTitle}</strong>
          <span>{copy.bannerText}</span>
        </div>
      </div>
      <div className="structure-grid">
        <section className="structure-card structure-card-wide">
          <h3 className="card-label">{copy.facts}</h3>
          {item.facts.map((fact, index) => (
            <div className="fact-line" key={index}>
              <span className="fact-check"><Icon n="check" /></span>
              <span>{fact}</span>
              <small>{copy.factSource}</small>
            </div>
          ))}
        </section>
        <section className="structure-card">
          <h3 className="card-label">{copy.topic}</h3>
          <div className="match-preview">
            <strong>{item.category}</strong>
            <span>{item.tags.join(" · ")}</span>
            <b>{item.complexity} · {item.minutes}</b>
          </div>
          {choices.length > 0 && (
            <div className="intake-answers">
              <h3 className="card-label">{copy.answers}</h3>
              {choices.map(({ label, value }) => (
                <div className="summary-row" key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="structure-card issue-card">
          <h3 className="card-label">{copy.toCheck}</h3>
          <div className="issue">
            <b>{copy.missing(item.missing)}</b>
            <span>{copy.missingText}</span>
          </div>
          <div className="issue">
            <b>{copy.sourcesTitle}</b>
            <span>{copy.sourcesText}</span>
          </div>
        </section>
      </div>
      <section className="anonymisation-review">
        <div className="block-title">
          <span>{copy.privacyTag}</span>
          <h2>{copy.privacyTitle}</h2>
          <small>{copy.privacyNote}</small>
        </div>
        <p>{copy.privacyText}</p>
        <details className="original-text">
          <summary>{copy.onlyYou}</summary>
          <p>{item.originalDescription || copy.originalMissing}</p>
          {item.originalExternalAi && (
            <>
              <b>{copy.fields.externalAi}</b>
              <p>{item.originalExternalAi}</p>
            </>
          )}
        </details>
        <div className="shared-fields">
          <h3 className="card-label">{copy.toExperts}</h3>
          <SharedField
            id="shared-text"
            label={copy.fields.text}
            rows={6}
            max={TEXT_LIMITS.situation}
            required
            value={shared.text}
            onChange={(text) => change({ text })}
          />
          <SharedField
            id="shared-question"
            label={copy.fields.question}
            rows={2}
            max={TEXT_LIMITS.question}
            required
            value={shared.question}
            onChange={(question) => change({ question })}
          />
          {freeAnswers.map(({ id, label }) => (
            <SharedField
              key={id}
              id={`shared-answer-${id}`}
              label={label}
              rows={2}
              max={TEXT_LIMITS.intakeAnswer}
              value={shared.answers[id]}
              onChange={(value) => change({ answers: { ...shared.answers, [id]: value } })}
            />
          ))}
          {item.externalAi !== undefined && (
            <SharedField
              id="shared-external-ai"
              label={copy.fields.externalAi}
              help={copy.fields.externalAiHelp}
              rows={5}
              max={TEXT_LIMITS.externalAi}
              value={shared.externalAi}
              onChange={(externalAi) => change({ externalAi })}
            />
          )}
        </div>
        {!recognisable && <div className="privacy-safe">{copy.noFindings}</div>}
        <label className="approval-row">
          <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
          <span>{copy.approve}</span>
        </label>
        <div className="privacy-review-actions">
          <span role="status">{recognisable ? copy.removeFirst : copy.ready}</span>
        </div>
      </section>
      <div className="structure-actions">
        <button className="button secondary" onClick={later}>{copy.later}</button>
        <ActionButton className="button primary" busy={busy} disabled={!ready} onClick={() => confirm(shared)}>
          {copy.confirm} <Icon n="arrow" />
        </ActionButton>
      </div>
    </section>
  );
}
