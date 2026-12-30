/** Small shared presentation helpers for the workspace screens. */
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { workspaceLabels } from "../platform/workspace-labels";

const iconPaths = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  check: "m5 12 4 4L19 6",
  shield: "M12 3 4.8 6v5c0 4.7 3 8.4 7.2 10 4.2-1.6 7.2-5.3 7.2-10V6L12 3Z",
  file: "M6 3h8l4 4v14H6zM14 3v5h4",
  search: "m20 20-4-4m1-5a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z",
  lock: "M7 10V8a5 5 0 0 1 10 0v2m-9 0h8v10H8z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-7 13h4",
};

export function Icon({ n }: { n: keyof typeof iconPaths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
      <path d={iconPaths[n]} />
    </svg>
  );
}

/**
 * Button that starts an action. While the action runs it is marked as disabled
 * but keeps the keyboard focus; the hook ignores a second press.
 */
export function ActionButton({ busy, ...props }: ComponentPropsWithoutRef<"button"> & { busy: boolean }) {
  return <button type="button" aria-disabled={busy || undefined} {...props} />;
}

export function ExampleButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="example-button" onClick={onClick}>
      <Icon n="file" /> {workspaceLabels.example}
    </button>
  );
}

/** Titled dossier block; `id` makes it a focus target for "go to" buttons. */
export function Block({
  id,
  title,
  note,
  className = "",
  children,
}: {
  id?: string;
  title: string;
  note?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`section-block ${className}`.trim()} id={id} tabIndex={id ? -1 : undefined}>
      <div className="block-title">
        <h2>{title}</h2>
        {note && <small>{note}</small>}
      </div>
      {children}
    </section>
  );
}

/** Scrolls to a block and moves keyboard focus there; respects reduced motion. */
export function goTo(id: string) {
  const target = document.getElementById(id);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  target?.focus({ preventScroll: true });
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
