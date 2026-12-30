import Link from "next/link";
import type { ReactNode } from "react";
import type { Role } from "../lib/case-model";
import { labels } from "../platform/labels";
import { brand, paths, siteConfig } from "../platform/site";
import { plainText, Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { DemoFlow } from "./DemoFlow";
import { Icon } from "./parts";

export type View = "dashboard" | "structured" | "case" | "jobboard" | "review" | "admin";

export const roleHome = { customer: "dashboard", advisor: "jobboard", admin: "admin" } as const satisfies Record<Role, View>;

const { shell, roles, roleInitials, roleHome: roleHomeLabels } = workspaceLabels;
const homeLabels: Record<Role, string> = {
  customer: shell.questions,
  advisor: shell.assignments,
  admin: shell.control,
};

/** Bar that says what environment this is, header and progress bar around every workspace screen. */
export function WorkspaceShell({
  mode,
  role,
  view,
  delivered,
  show,
  changeRole,
  reset,
  children,
}: {
  mode: keyof typeof shell.mode;
  role: Role;
  view: View;
  delivered: boolean;
  show: (view: View) => void;
  changeRole: (role: Role) => void;
  reset: () => void;
  children: ReactNode;
}) {
  const environment = shell.mode[mode];
  const home = roleHome[role];
  const initials = role === "advisor" ? siteConfig.demo.expert.initials : roleInitials[role];
  return (
    <main id="main-content" className="workspace">
      <div className="demo-guard">
        <Icon n="shield" />
        <div className="demo-guard-copy">
          <strong>{environment.title}</strong>
          <span>{environment.notice ?? <Text value={brand.demoNotice} />}</span>
        </div>
        <label className="demo-role-select">
          <span>{shell.viewAs}</span>
          <select value={role} onChange={(event) => changeRole(event.target.value as Role)}>
            {Object.entries(roles).map(([value, label]) => (
              <option value={value} key={value}>{label}</option>
            ))}
          </select>
        </label>
        <details className="demo-tools">
          <summary>{environment.tools}</summary>
          <div className="demo-tools-panel">
            <span>{environment.toolsNote}</span>
            <button className="demo-reset" onClick={reset}>{environment.reset}</button>
          </div>
        </details>
      </div>
      <header className="topbar">
        <Link className="brand" href={paths.home} aria-label={`${plainText(brand.name)} — ${labels.homeAria}`}>
          <span className="brand-mark">{brand.logoMark}</span>
          <span><Text value={brand.name} /></span>
          <small><Text value={brand.tagline} /></small>
        </Link>
        <nav aria-label={labels.mainNav}>
          <Link href={paths.home}>{shell.start}</Link>
          <button
            className={view === home ? "active" : ""}
            aria-current={view === home ? "page" : undefined}
            onClick={() => show(home)}
          >
            {homeLabels[role]}
          </button>
          {role === "customer" && <Link href={paths.ask}><Text value={brand.copy.nav.ask} /></Link>}
        </nav>
        <button className="profile-shortcut" onClick={() => show(home)}>
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span>{roleHomeLabels[role]}</span>
        </button>
      </header>
      <DemoFlow role={role} view={view} tag={environment.tag} delivered={delivered} show={show} />
      {children}
    </main>
  );
}
