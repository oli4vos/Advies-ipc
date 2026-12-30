import { useState } from "react";
import type { CaseItem, Status } from "../lib/case-model";
import { workspaceLabels } from "../platform/workspace-labels";
import { ActionButton, Icon } from "./parts";
import { canPublish, isReferred, needsPlatformDecision, needsStructureCheck, statusText } from "./status";

const copy = workspaceLabels.admin;
const LOG_LENGTH = 6;

type Group = keyof typeof copy.groups;

function adminGroup(item: CaseItem): Group {
  if (isReferred(item)) return "referred";
  return item.status === "PENDING_REVIEW" || needsPlatformDecision(item) ? "action" : "running";
}

function rowNote(item: CaseItem): string {
  if (needsStructureCheck(item)) return copy.waitsForCustomer;
  return needsPlatformDecision(item) ? copy.surchargePending : statusText[item.status];
}

export function Admin({
  cases,
  pending,
  open,
  publish,
}: {
  cases: CaseItem[];
  /** Codes of the cases with an action under way. */
  pending: string[];
  open: (code: string) => void;
  publish: (code: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const query = search.trim().toLowerCase();
  const visible = cases
    .filter((item) => !status || item.status === status)
    .filter((item) => `${item.id} ${item.title} ${item.category}`.toLowerCase().includes(query));
  const log = cases.flatMap((item) => item.history.slice(0, 2).map((event) => ({ ...event, id: item.id }))).slice(0, LOG_LENGTH);

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p>{copy.lead}</p>
        </div>
        <div className="admin-stat">
          <strong>{cases.filter(canPublish).length}</strong>
          <span>{copy.waiting}</span>
        </div>
      </div>
      <div className="admin-toolbar">
        <label className="board-search">
          <Icon n="search" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} aria-label={copy.search} />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value as Status | "")} aria-label={copy.filterAria}>
          <option value="">{copy.allStatuses}</option>
          {Object.entries(statusText).map(([value, label]) => (
            <option value={value} key={value}>{label}</option>
          ))}
        </select>
        <span className="admin-result-count" role="status">{copy.result(visible.length, cases.length)}</span>
      </div>
      <div className="admin-grid">
        <div>
          {(Object.keys(copy.groups) as Group[]).map((group) => {
            const items = visible.filter((item) => adminGroup(item) === group);
            if (items.length === 0) return null;
            return (
              <section className="admin-group" key={group} aria-labelledby={`admin-${group}`}>
                <div className="dashboard-group-head">
                  <h2 id={`admin-${group}`}>{copy.groups[group]}</h2>
                  <span>{items.length}</span>
                </div>
                <div className="admin-list">
                  {items.map((item) => (
                    <div className="admin-row" key={item.id}>
                      <div>
                        <span className="case-code">{item.id}</span>
                        <strong>{item.title}</strong>
                        <small>{item.category} · {rowNote(item)}</small>
                      </div>
                      <div className="admin-actions">
                        <button className="text-button" onClick={() => open(item.id)} aria-label={`${copy.view} ${item.id}`}>
                          {copy.view}
                        </button>
                        {canPublish(item) && (
                          <ActionButton
                            className="button primary compact"
                            busy={pending.includes(item.id)}
                            onClick={() => publish(item.id)}
                          >
                            {workspaceLabels.decision.actions.publish}
                          </ActionButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {visible.length === 0 && (
            <div className="empty-state">
              <strong>{copy.empty}</strong>
              <span>{copy.emptyText}</span>
            </div>
          )}
        </div>
        <div className="admin-note">
          <Icon n="shield" />
          <h3>{copy.exampleTitle}</h3>
          <div className="redacted">
            <span>{copy.exampleOriginal}</span>
            <p>{copy.exampleOriginalText}</p>
          </div>
          <div className="redacted safe">
            <span>{copy.exampleSafe}</span>
            <p>{copy.exampleSafeText}</p>
          </div>
          <small>{copy.exampleNote}</small>
        </div>
      </div>
      <div className="audit">
        <p className="eyebrow">{copy.log}</p>
        {log.length === 0 && <small>{copy.logEmpty}</small>}
        {log.map((event, index) => (
          <div key={`${event.id}-${index}`}>
            <span>{event.date}</span>
            <b>{copy.logCase(event.id)}</b>
            <span>{event.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
