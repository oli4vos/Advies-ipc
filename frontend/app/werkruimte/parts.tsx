/** Small shared presentation helpers for the workspace screens. */
export function Icon({ n }: { n: string }) {
  const p: Record<string, string> = {
    arrow: "M5 12h14m-6-6 6 6-6 6",
    check: "m5 12 4 4L19 6",
    shield: "M12 3 4.8 6v5c0 4.7 3 8.4 7.2 10 4.2-1.6 7.2-5.3 7.2-10V6L12 3Z",
    clock: "M12 7v5l3 2",
    file: "M6 3h8l4 4v14H6zM14 3v5h4",
    search: "m20 20-4-4m1-5a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z",
    lock: "M7 10V8a5 5 0 0 1 10 0v2m-9 0h8v10H8z",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-7 13h4",
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
      <path d={p[n] || p.arrow} />
    </svg>
  );
}

export function ExampleButton({ onClick, label = "Voorbeeld invullen" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="example-button" onClick={onClick}>
      <Icon n="file" /> {label}
    </button>
  );
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
