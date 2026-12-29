import { useState } from "react";
import type { CaseItem } from "../lib/case-model";
import { Icon } from "./parts";

export function Jobboard({
  cases,
  filter,
  setFilter,
  open,
}: {
  cases: CaseItem[];
  filter: string;
  setFilter: (v: string) => void;
  open: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("match");
  const [mode, setMode] = useState<"available" | "mine">("available");
  const [showProfile, setShowProfile] = useState(false);
  const availableCases = cases.filter(
    (item) =>
      mode === "mine"
        ? item.claims?.some((claim) => claim.expert_name === "Mara van Dijk")
        : item.status === "PUBLISHED" || item.status === "CLAIMED",
  );
  const visibleCases = [...availableCases]
    .filter((item) => {
      if (!search.trim()) return true;
      const haystack = [item.title, item.summary, item.category, ...item.tags]
        .join(" ")
        .toLowerCase();
      return haystack.includes(search.trim().toLowerCase());
    })
    .sort((a, b) => {
      if (sort === "fee") return Number(b.fee) - Number(a.fee);
      if (sort === "time") return Number(a.minutes.match(/\d+/)?.[0] || 999) - Number(b.minutes.match(/\d+/)?.[0] || 999);
      return b.match - a.match;
    });
  return (
    <section className="page">
      <div className="page-head board-head">
        <div>
          <p className="eyebrow">ADVISEUR / OPDRACHTEN</p>
          <h1>Opdrachten die bij u passen.</h1>
          <p>
            Compacte, geanonimiseerde casussen. Eerst de kern, dan pas het
            dossier.
          </p>
        </div>
        <button className="profile-chip profile-trigger" onClick={() => setShowProfile((value) => !value)}>
          <span className="avatar large">MV</span>
          <span>
            <b>Mara van Dijk</b>
            <small>Loonheffingen-specialist · actief</small>
          </span>
          <span className="profile-chevron">{showProfile ? "−" : "+"}</span>
        </button>
      </div>
      {showProfile && (
        <div className="profile-panel">
          <div>
            <p className="eyebrow">UW ADVISEURSPROFIEL</p>
            <h2>Mara van Dijk</h2>
            <p className="muted">Loonheffingen-specialist · 4,8 van 5 uit 27 beoordelingen · actief</p>
          </div>
          <div className="profile-details">
            <div><small>Specialisaties</small><b>Meerdere dienstbetrekkingen · werknemersverzekeringen · loonadministratie</b></div>
            <div><small>Voorkeur</small><b>Particulier en werkgever · 20–45 minuten · vanaf €40</b></div>
          </div>
        </div>
      )}
      <div className="board-mode" aria-label="Opdrachtenweergave">
        <button className={mode === "available" ? "active" : ""} onClick={() => setMode("available")}>Beschikbaar</button>
        <button className={mode === "mine" ? "active" : ""} onClick={() => setMode("mine")}>Mijn opdrachten</button>
      </div>
      <div className="board-toolbar">
        <div className="result-count">
          <strong>{visibleCases.length}</strong> {mode === "mine" ? "opdrachten in behandeling" : "passende demo-opdrachten"}
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option>Alle specialisaties</option>
          <option>Loonheffingen</option>
          <option>Btw</option>
          <option>Inkomstenbelasting</option>
        </select>
        <label className="board-search">
          <Icon n="search" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Zoek op titel, tag of kernvraag" />
        </label>
        <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sorteer opdrachten">
          <option value="match">Beste aansluiting</option>
          <option value="fee">Hoogste vergoeding</option>
          <option value="time">Kortste behandeltijd</option>
        </select>
      </div>
      <div className="job-list">
        {visibleCases.map((item, index) => (
          <article
            className="job-row"
            key={item.id}
            style={{ "--index": index } as React.CSSProperties}
          >
            <div className="job-main">
              <div className="job-meta">
                <span className="case-code">{item.id}</span>
                <span className="category">{item.category}</span>
                <span className={`status ${item.status.toLowerCase()}`}>
                  {item.status === "PUBLISHED"
                    ? "Open"
                    : item.status === "CLAIMED"
                      ? "Interesse getoond"
                      : "In behandeling"}
                </span>
              </div>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <div className="tags">
                {item.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>
            <div className="job-facts">
              <div>
                <small>Complexiteit</small>
                <b>{item.complexity}</b>
              </div>
              <div>
                <small>Behandeltijd</small>
                <b>{item.minutes}</b>
              </div>
              <div>
                <small>Vergoeding</small>
                <b>€{item.fee}</b>
              </div>
              <div>
                <small>Aansluiting op profiel</small>
                <b className="match">{item.match}%</b>
              </div>
            </div>
            <button
              className="button secondary compact"
              onClick={() => open(item.id)}
            >
              Bekijk casus <Icon n="arrow" />
            </button>
          </article>
        ))}
        {visibleCases.length === 0 && (
          <div className="empty-state">
            <strong>{mode === "mine" ? "Nog geen eigen opdrachten" : search ? "Geen casus gevonden" : "Geen openstaande opdrachten"}</strong>
            <span>{mode === "mine" ? "Opdrachten verschijnen hier zodra een klant uw interesse heeft geselecteerd." : "Pas uw zoekopdracht aan of publiceer eerst een casus via de beheerdersrol."}</span>
          </div>
        )}
      </div>
    </section>
  );
}
