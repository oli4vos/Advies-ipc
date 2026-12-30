import { useState, type CSSProperties } from "react";
import type { CaseItem } from "../lib/case-model";
import { domain, siteConfig } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { Icon } from "./parts";
import { feeText, isClaimable, isOwnAssignment, statusText } from "./status";

const copy = workspaceLabels.board;
const { expert } = siteConfig.demo;

type Sort = "match" | "fee" | "time";

const shortestMinutes = (item: CaseItem) => Number(item.minutes.match(/\d+/)?.[0] ?? Infinity);

const comparators: Record<Sort, (a: CaseItem, b: CaseItem) => number> = {
  match: (a, b) => b.match - a.match,
  fee: (a, b) => b.fee - a.fee,
  time: (a, b) => shortestMinutes(a) - shortestMinutes(b),
};

export function Jobboard({ cases, open }: { cases: CaseItem[]; open: (code: string) => void }) {
  const [topicId, setTopicId] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("match");
  const [mode, setMode] = useState<"available" | "mine">("available");
  const [showProfile, setShowProfile] = useState(false);

  const query = search.trim().toLowerCase();
  const visible = cases
    .filter(mode === "mine" ? isOwnAssignment : isClaimable)
    .filter((item) => !topicId || item.topicId === topicId)
    .filter((item) =>
      [item.title, item.summary, item.category, item.customerQuestion, ...item.tags]
        .join(" ")
        .toLowerCase()
        .includes(query),
    )
    .sort(comparators[sort]);

  const empty = query || topicId
    ? [copy.emptySearch, copy.emptySearchText]
    : mode === "mine"
      ? [copy.emptyMine, copy.emptyMineText]
      : [copy.empty, copy.emptyText];

  return (
    <section className="page">
      <div className="page-head board-head">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p>{copy.lead}</p>
        </div>
        <button
          className="profile-chip profile-trigger"
          aria-expanded={showProfile}
          aria-controls="expert-profile"
          onClick={() => setShowProfile((value) => !value)}
        >
          <span className="avatar large" aria-hidden="true">{expert.initials}</span>
          <span>
            <b><Text value={expert.name} /></b>
            <small>{copy.demoProfile}</small>
          </span>
          <span className="profile-chevron" aria-hidden="true">{showProfile ? "−" : "+"}</span>
        </button>
      </div>
      {showProfile && (
        <div className="profile-panel" id="expert-profile">
          <div>
            <p className="eyebrow">{copy.profile}</p>
            <h2><Text value={expert.name} /></h2>
            <p className="muted"><Text value={domain.vocabulary.expert} /> · {copy.demoProfile}</p>
          </div>
          <div className="profile-details">
            <div><small>{copy.specialisms}</small><b><Text value={expert.specialisms.join(" · ")} /></b></div>
            <div><small>{copy.preference}</small><b><Text value={expert.preference} /></b></div>
          </div>
        </div>
      )}
      <div className="board-mode" role="group" aria-label={copy.modeAria}>
        {(["available", "mine"] as const).map((value) => (
          <button className={mode === value ? "active" : ""} aria-pressed={mode === value} onClick={() => setMode(value)} key={value}>
            {copy[value]}
          </button>
        ))}
      </div>
      <div className="board-toolbar">
        <div className="result-count" role="status">
          {mode === "mine" ? copy.resultMine(visible.length) : copy.resultAvailable(visible.length)}
        </div>
        <select value={topicId} onChange={(event) => setTopicId(event.target.value)} aria-label={copy.filterAria}>
          <option value="">{copy.allTopics}</option>
          {domain.topics.map(({ id, label }) => (
            <option value={id} key={id}>{label}</option>
          ))}
        </select>
        <label className="board-search">
          <Icon n="search" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} aria-label={copy.search} />
        </label>
        <select value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label={copy.sortAria}>
          <option value="match">{cases.some(({ match }) => match > 0) ? copy.sortMatch : copy.sortNewest}</option>
          <option value="fee">{copy.sortFee}</option>
          <option value="time">{copy.sortTime}</option>
        </select>
      </div>
      <div className="job-list">
        {visible.map((item, index) => (
          <article className="job-row" key={item.id} style={{ "--index": index } as CSSProperties}>
            <div className="job-main">
              <div className="job-meta">
                <span className="case-code">{item.id}</span>
                <span className="category">{item.category}</span>
                <span className={`status ${item.status.toLowerCase()}`}>
                  {isClaimable(item) ? copy.open : statusText[item.status]}
                </span>
              </div>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <div className="tags">
                {item.tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
            </div>
            <div className="job-facts">
              <div><small>{workspaceLabels.detail.complexity}</small><b>{item.complexity}</b></div>
              <div><small>{workspaceLabels.detail.time}</small><b>{item.minutes}</b></div>
              <div><small>{workspaceLabels.detail.fee}</small><b>{feeText(item)}</b></div>
              {item.match > 0 && <div><small>{copy.matchLabel}</small><b className="match">{item.match}%</b></div>}
            </div>
            <button className="button secondary compact" onClick={() => open(item.id)}>
              {copy.view} <Icon n="arrow" />
            </button>
          </article>
        ))}
        {visible.length === 0 && (
          <div className="empty-state">
            <strong>{empty[0]}</strong>
            <span>{empty[1]}</span>
          </div>
        )}
      </div>
    </section>
  );
}
