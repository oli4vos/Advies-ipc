import { useState, type ReactNode } from "react";
import { findSensitiveData } from "../lib/anonymisation";
import type { CaseItem } from "../lib/case-model";
import { workspaceLabels } from "../platform/workspace-labels";
import { Icon } from "./parts";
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

/** The customer checks facts and anonymised text before anyone else sees them. */
export function StructuredCase({
  item,
  confirm,
  later,
}: {
  item: CaseItem;
  confirm: (anonymizedText: string) => void;
  later: () => void;
}) {
  const [approved, setApproved] = useState(false);
  const [text, setText] = useState(item.anonymizedDescription || item.summary);
  const findings = findSensitiveData(text);
  const ready = approved && findings.length === 0 && text.trim().length > 0;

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
        <section className="structure-card">
          <h3 className="card-label">{copy.question}</h3>
          <h2>{item.customerQuestion}</h2>
          <small>{copy.questionNote}</small>
        </section>
        <section className="structure-card">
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
          {item.intakeSummary.length > 0 && (
            <div className="intake-answers">
              <h3 className="card-label">{copy.answers}</h3>
              {item.intakeSummary.map(({ label, value }) => (
                <div className="summary-row" key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          )}
          {item.externalAi && (
            <div className="external-mini">
              <b>{copy.externalTitle}</b>
              <span>{copy.externalText}</span>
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
        <div className="anonymisation-columns">
          <div>
            <span className="card-label">{copy.onlyYou}</span>
            <p>{item.originalDescription || copy.originalMissing}</p>
          </div>
          <div className="anonymised-preview">
            <span className="card-label">{copy.toExperts}</span>
            <div className="privacy-preview-text">{markFindings(text, findings)}</div>
            <label className="privacy-edit-label">
              {copy.editLabel}
              <textarea
                rows={6}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setApproved(false);
                }}
              />
            </label>
            {findings.length > 0 ? (
              <div className="privacy-warning" role="status">
                <b>{copy.findings(findings.length)}</b>
                <span>{findings.map((finding) => finding.label).join(" · ")}</span>
              </div>
            ) : (
              <div className="privacy-safe" role="status">{copy.noFindings}</div>
            )}
          </div>
        </div>
        <label className="approval-row">
          <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
          <span>{copy.approve}</span>
        </label>
        <div className="privacy-review-actions">
          <span>{findings.length > 0 ? copy.removeFirst : copy.ready}</span>
        </div>
      </section>
      <div className="structure-actions">
        <button className="button secondary" onClick={later}>{copy.later}</button>
        <button className="button primary" disabled={!ready} onClick={() => confirm(text)}>
          {copy.confirm} <Icon n="arrow" />
        </button>
      </div>
    </section>
  );
}
