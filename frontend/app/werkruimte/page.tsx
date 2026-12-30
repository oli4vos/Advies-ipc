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
import { emptyReview, Review, type ReviewDraft } from "./Review";
import { roleHome, WorkspaceShell, type View } from "./WorkspaceShell";
import { needsStructureCheck } from "./status";
import { StructuredCase } from "./StructuredCase";

const { notices } = workspaceLabels;

export default function Workspace() {
  const [role, setRole] = useState<Role>("customer");
  const [view, setView] = useState<View>("dashboard");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const onNotice = useCallback((text: string, failed = false) => setNotice({ text, failed }), []);
  /** Unsent reviews by case code. Kept in memory only: this text belongs to a real question. */
  const [drafts, setDrafts] = useState<Record<string, ReviewDraft>>({});
  const workspace = useCaseWorkspace({ role, onNotice });
  const { cases, ready, loadError, pending, completed, actions } = workspace;
  const selected = cases.find((item) => item.id === selectedId);

  const show = useCallback((next: View, code?: string) => {
    if (code) setSelectedId(code);
    setView(next);
  }, []);
  const open = (code: string) => show("case", code);
  const changeRole = (next: Role) => {
    setNotice(null);
    setRole(next);
    setView(roleHome[next]);
  };

  // The intake links here with ?case=CODE. Handle it once, after loading.
  useEffect(() => {
    if (!ready || loadError) return;
    const code = new URLSearchParams(window.location.search).get("case");
    if (!code) return;
    const target = cases.find((item) => item.id === code);
    if (target) show(needsStructureCheck(target) ? "structured" : "case", code);
    else onNotice(notices.notFound(code), true);
    window.history.replaceState(null, "", window.location.pathname);
  }, [cases, loadError, onNotice, ready, show]);

  // Screen changes happen without a page load: start at the top and move focus.
  const content = useRef<HTMLDivElement>(null);
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [view]);

  // After an action the pressed button is gone: continue at what is needed now.
  const previousCompleted = useRef(completed);
  useEffect(() => {
    if (previousCompleted.current === completed) return;
    previousCompleted.current = completed;
    const decision = content.current?.querySelector<HTMLElement>("#case-decision-title");
    if (decision) decision.focus();
    else content.current?.focus({ preventScroll: true });
  }, [completed]);

  const screen = (item: CaseItem | undefined) => {
    if (view === "dashboard") return <CustomerDashboard cases={cases} open={open} />;
    if (view === "jobboard") return <Jobboard cases={cases} open={open} />;
    if (view === "admin") return <Admin cases={cases} pending={pending} open={open} publish={actions.publish} />;
    if (!item) return null;
    const busy = pending.includes(item.id);
    if (view === "structured") {
      return (
        <StructuredCase
          key={item.id}
          item={item}
          busy={busy}
          later={() => show("case")}
          confirm={async (shared) => {
            if (await actions.confirmStructure(item.id, shared)) show("case");
          }}
        />
      );
    }
    if (view === "review") {
      return (
        <Review
          key={item.id}
          item={item}
          busy={busy}
          draft={drafts[item.id] ?? emptyReview}
          setDraft={(draft) => setDrafts((current) => ({ ...current, [item.id]: draft }))}
          back={() => show("case")}
          submit={async (input) => {
            if (!(await actions.review(item.id, input))) return;
            setDrafts(({ [item.id]: _sent, ...others }) => others);
            show("case");
          }}
        />
      );
    }
    return (
      <CaseDetail
        key={item.id}
        item={item}
        role={role}
        busy={busy}
        actions={actions}
        downloadAttachment={workspace.downloadAttachment}
        back={() => show(roleHome[role])}
        checkStructure={() => show("structured")}
        review={() => show("review")}
      />
    );
  };

  return (
    <WorkspaceShell
      mode={workspace.mode}
      role={role}
      view={view}
      delivered={view === "case" && selected?.status === "DELIVERED"}
      show={show}
      changeRole={changeRole}
      reset={() => {
        if (workspace.mode === "demo") {
          changeRole("customer");
          setDrafts({});
        }
        void workspace.reset();
      }}
    >
      {notice && (
        <div className="notice" role={notice.failed ? "alert" : "status"}>
          {!notice.failed && <Icon n="check" />}
          {notice.text}
          <button onClick={() => setNotice(null)}>{workspaceLabels.close}</button>
        </div>
      )}
      <div className="workspace-content" ref={content} tabIndex={-1}>
        {!ready && <p className="page muted" role="status">{workspaceLabels.loading}</p>}
        {ready && loadError && (
          <section className="page">
            <div className="empty-state" role="alert">
              <strong>{notices.loadFailed}</strong>
              <span>{loadError}</span>
              <button className="button primary compact" onClick={() => void workspace.retry()}>{notices.retry}</button>
            </div>
          </section>
        )}
        {ready && !loadError && screen(selected)}
      </div>
    </WorkspaceShell>
  );
}
