import Link from "next/link";
import type { CaseItem } from "../lib/case-model";
import { brand, paths } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { Icon } from "./parts";
import { customerGroup, customerGroups, customerStatusLabel, needsCustomer, nextStepForCase } from "./status";

const { dashboard } = workspaceLabels;

export function CustomerDashboard({ cases, open }: { cases: CaseItem[]; open: (code: string) => void }) {
  const attention = cases.filter(needsCustomer).length;
  return (
    <section className="page customer-dashboard">
      <div className="page-head dashboard-head">
        <div>
          <p className="eyebrow">{dashboard.eyebrow}</p>
          <h1>{dashboard.title}</h1>
          <p>{dashboard.lead}</p>
        </div>
        <Link className="button primary" href={paths.ask}>{dashboard.newQuestion} <Icon n="arrow" /></Link>
      </div>
      {attention > 0 && (
        <div className="customer-alert">
          <Icon n="bell" />
          <div>
            <strong>{dashboard.attention(attention)}</strong>
            <span>{dashboard.attentionHelp}</span>
          </div>
        </div>
      )}
      <div className="dashboard-list">
        {customerGroups.map(([key, label]) => {
          const items = cases.filter((item) => customerGroup(item) === key);
          if (items.length === 0) return null;
          return (
            <section className="dashboard-group" key={key} aria-labelledby={`group-${key}`}>
              <div className="dashboard-group-head">
                <h2 id={`group-${key}`}>{label}</h2>
                <span>{items.length}</span>
              </div>
              {items.map((item) => (
                <button className="dashboard-case" key={item.id} onClick={() => open(item.id)}>
                  <span className={`status ${item.status.toLowerCase()}`}>
                    {customerStatusLabel(item)}
                  </span>
                  <span className="dashboard-case-copy">
                    <strong>{item.title}</strong>
                    <small>{nextStepForCase(item)}</small>
                  </span>
                  <span className="dashboard-case-meta">{item.category}<Icon n="arrow" /></span>
                </button>
              ))}
            </section>
          );
        })}
        {cases.length === 0 && (
          <div className="empty-state">
            <strong>{dashboard.emptyTitle}</strong>
            <span>{dashboard.emptyText}</span>
            <Link className="button primary compact" href={paths.ask}><Text value={brand.copy.nav.ask} /></Link>
          </div>
        )}
      </div>
    </section>
  );
}
