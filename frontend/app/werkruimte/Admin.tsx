import { useState } from "react";
import type { CaseItem } from "../lib/case-model";
import { Icon } from "./parts";
import { statusText } from "./status";

export function Admin({
  cases,
  open,
  publish,
}: {
  cases: CaseItem[];
  open: (id: string) => void;
  publish: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Alle statussen");
  const visibleCases = [...cases]
    .filter((item) => statusFilter === "Alle statussen" || item.status === statusFilter)
    .filter((item) => {
      if (!search.trim()) return true;
      return `${item.id} ${item.title} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase());
    })
    .sort((a, b) => Number(b.status === "PENDING_REVIEW") - Number(a.status === "PENDING_REVIEW"));
  const auditItems = cases
    .flatMap((item) => item.history.slice(0, 2).map((event) => ({ ...event, id: item.id })))
    .slice(0, 6);
  return (
    <section className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">BEHEERDER / CONTROLE</p>
          <h1>Controle vóór publicatie.</h1>
          <p>
            Bekijk anonimisering, voortgang en het controlelogboek voordat een casus voor
            adviseurs zichtbaar wordt.
          </p>
        </div>
        <div className="admin-stat">
          <strong>
            {cases.filter((c) => c.status === "PENDING_REVIEW").length}
          </strong>
          <span>wachten op controle</span>
        </div>
      </div>
      <div className="admin-toolbar">
        <label className="board-search">
          <Icon n="search" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Zoek op casus, titel of categorie" />
        </label>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter casussen op status">
          <option>Alle statussen</option>
          <option value="PENDING_REVIEW">Wacht op controle</option>
          <option value="PUBLISHED">Beschikbaar voor adviseurs</option>
          <option value="CLAIMED">Adviseur heeft interesse</option>
          <option value="IN_REVIEW">In behandeling</option>
          <option value="DELIVERED">Antwoord beschikbaar</option>
        </select>
        <span className="admin-result-count">{visibleCases.length} van {cases.length} casussen</span>
      </div>
      <div className="admin-grid">
        <div className="admin-list">
          {visibleCases.map((item) => (
            <div className="admin-row" key={item.id}>
              <div>
                <span className="case-code">{item.id}</span>
                <strong>{item.title}</strong>
                <small>
                  {item.category} · {statusText[item.status]}
                </small>
              </div>
              <div className="admin-actions">
                <button className="text-button" onClick={() => open(item.id)}>
                  Bekijk
                </button>
                {item.status === "PENDING_REVIEW" && (
                  <button
                    className="button primary compact"
                    onClick={() => publish(item.id)}
                  >
                    Publiceren
                  </button>
                )}
              </div>
            </div>
          ))}
          {visibleCases.length === 0 && <div className="empty-state"><strong>Geen casussen gevonden</strong><span>Pas de zoekterm of statusfilter aan.</span></div>}
        </div>
        <div className="admin-note">
          <Icon n="shield" />
          <h3>Anonimiseringsvoorbeeld</h3>
          <div className="redacted">
            <span>Origineel</span>
            <p>De heer [PERSOON] werkt bij [WERKGEVER] op [ADRES].</p>
          </div>
          <div className="redacted safe">
            <span>Voor adviseurs</span>
            <p>
              Een werknemer werkt bij een werkgever op een niet nader genoemd
              adres.
            </p>
          </div>
          <small>
            Oorspronkelijke informatie blijft alleen zichtbaar voor klant en beheerder. De
            demo vervangt herkenbare patronen lokaal.
          </small>
        </div>
      </div>
      <div className="audit">
        <p className="eyebrow">CONTROLELOGBOEK</p>
        {auditItems.length === 0 && <small>Nog geen statuswijzigingen beschikbaar.</small>}
        {auditItems.map((event, index) => (
          <div key={`${event.id}-${event.label}-${index}`}>
            <span>{event.date}</span>
            <b>Casus {event.id}</b>
            <span>{event.label}</span>
            <small>{event.label.toLowerCase().includes("ai") ? "demofunctie · geen externe AI-dienst" : "voortgangswijziging · controlelogboek van de demo"}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
