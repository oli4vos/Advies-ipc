"use client";
import "../ux-extra.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCaseWorkspace } from "../hooks/use-case-workspace";
import type { CaseItem, Role } from "../lib/case-model";
import { workspaceLabels } from "../platform/workspace-labels";
import { Admin } from "./Admin";
import { CaseDetail } from "./CaseDetail";
import { CustomerDashboard } from "./CustomerDashboard";
import { Jobboard } from "./Jobboard";
import { Icon } from "./parts";
import { Review } from "./Review";
import { roleHome, WorkspaceShell, type View } from "./WorkspaceShell";
import { needsStructureCheck } from "./status";
import { StructuredCase } from "./StructuredCase";

export default function Workspace() {
  const [role, setRole] = useState<Role>("customer");
  const [view, setView] = useState<View>("dashboard");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const { cases, ready, actions, downloadAttachment, reset } = useCaseWorkspace({ role, onNotice: setNotice });
  const selected = cases.find((item) => item.id === selectedId);

  const show = useCallback((next: View, code?: string) => {
    if (code) setSelectedId(code);
    setView(next);
  }, []);
  const open = (code: string) => show("case", code);
  const changeRole = (next: Role) => {
    setNotice("");
    setRole(next);
    setView(roleHome[next]);
  };

  // The intake links here with ?case=CODE. Handle it once, after loading.
  useEffect(() => {
    if (!ready) return;
    const code = new URLSearchParams(window.location.search).get("case");
    if (!code) return;
    const target = cases.find((item) => item.id === code);
    if (target) show(needsStructureCheck(target) ? "structured" : "case", code);
    else setNotice(workspaceLabels.notices.notFound(code));
    window.history.replaceState(null, "", window.location.pathname);
  }, [cases, ready, show]);

  // Screen changes happen without a page load: start at the top and move focus.
  const content = useRef<HTMLDivElement>(null);
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [view]);

  const screen = (item: CaseItem | undefined) => {
    if (view === "dashboard") return <CustomerDashboard cases={cases} open={open} />;
    if (view === "jobboard") return <Jobboard cases={cases} open={open} />;
    if (view === "admin") return <Admin cases={cases} open={open} publish={actions.publish} />;
    if (!item) return null;
    if (view === "structured") {
      return (
        <StructuredCase
          key={item.id}
          item={item}
          later={() => show("case")}
          confirm={async (text) => {
            if (await actions.confirmStructure(item.id, text)) show("case");
          }}
        />
      );
    }
    if (view === "review") {
      return (
        <Review
          key={item.id}
          item={item}
          back={() => show("case")}
          submit={async (input) => {
            if (await actions.review(item.id, input)) show("case");
          }}
        />
      );
    }
    return (
      <CaseDetail
        key={item.id}
        item={item}
        role={role}
        actions={actions}
        downloadAttachment={downloadAttachment}
        back={() => show(roleHome[role])}
        checkStructure={() => show("structured")}
        review={() => show("review")}
      />
    );
  };

  return (
    <WorkspaceShell
      role={role}
      view={view}
      delivered={view === "case" && selected?.status === "DELIVERED"}
      show={show}
      changeRole={changeRole}
      reset={() => {
        changeRole("customer");
        reset();
      }}
    >
      {notice && (
        <div className="notice" role="status">
          <Icon n="check" />
          {notice}
          <button onClick={() => setNotice("")}>{workspaceLabels.close}</button>
        </div>
      )}
      <div className="workspace-content" ref={content} tabIndex={-1}>
        {ready ? screen(selected) : <p className="page muted" role="status">{workspaceLabels.loading}</p>}
      </div>
    </WorkspaceShell>
  );
}
