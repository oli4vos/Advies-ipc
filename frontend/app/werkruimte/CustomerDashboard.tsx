import type { CaseItem } from "../lib/case-model";
import { Icon } from "./parts";
import { customerStatusGroups, customerStatusLabel, nextStepForCase } from "./status";

export function CustomerDashboard({ cases, open, onIntake }: { cases: CaseItem[]; open: (id: string) => void; onIntake: () => void }) {
  const actionCases = cases.filter((item) =>
    ["CLAIMED", "AWAITING_PAYMENT", "NEEDS_INFORMATION", "AWAITING_INFORMATION_PAYMENT", "DELIVERED"].includes(item.status),
  );
  return (
    <section className="page customer-dashboard">
      <div className="page-head dashboard-head">
        <div>
          <p className="eyebrow">KLANT / MIJN CASUSSEN</p>
          <h1>Uw belastingvragen op één plek.</h1>
          <p>Zie per vraag wat er is gebeurd, wat er nu nodig is en wat de volgende stap wordt.</p>
        </div>
        <button className="button primary" onClick={onIntake}>Nieuwe vraag <Icon n="arrow" /></button>
      </div>
      {actionCases.length > 0 && (
        <div className="customer-alert">
          <Icon n="bell" />
          <div>
            <strong>{actionCases.length} casus{actionCases.length === 1 ? " vraagt" : "sen vragen"} uw aandacht</strong>
            <span>Open een casus om de volgende stap uit te voeren.</span>
          </div>
        </div>
      )}
      <div className="dashboard-list">
        {customerStatusGroups.map((group) => {
          const groupedCases = cases.filter((item) => group.statuses.includes(item.status));
          if (groupedCases.length === 0) return null;
          return (
            <section className="dashboard-group" key={group.key}>
              <div className="dashboard-group-head">
                <h2>{group.label}</h2>
                <span>{groupedCases.length}</span>
              </div>
              {groupedCases.map((item) => (
                <button className="dashboard-case" key={item.id} onClick={() => open(item.id)}>
                  <span className={`status ${item.status.toLowerCase()}`}>{customerStatusLabel(item.status)}</span>
                  <span className="dashboard-case-copy">
                    <strong>{item.title}</strong>
                    <small>{nextStepForCase(item)}</small>
                  </span>
                  <span className="dashboard-case-meta">{item.category} · {item.year}<Icon n="arrow" /></span>
                </button>
              ))}
            </section>
          );
        })}
        {cases.length === 0 && (
          <div className="empty-state">
            <strong>Nog geen vragen</strong>
            <span>Begin met uw eerste vraag. U kunt ook een rommelig verhaal of bestaand AI-antwoord plaatsen.</span>
            <button className="button primary compact" onClick={onIntake}>Vraag voorleggen</button>
          </div>
        )}
      </div>
    </section>
  );
}
