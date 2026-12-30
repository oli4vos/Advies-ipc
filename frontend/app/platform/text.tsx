/**
 * Config text resolution.
 *
 *  - Tokens like {brand.name}, {domain.vocabulary.expert} or {price.from} are
 *    interpolated against the active site config (any dotted path under
 *    brand / domain / platform works; price.from is computed).
 *  - A string starting with platform.placeholderPrefix ("TODO:") is a
 *    placeholder: it is shown without the prefix, visibly marked.
 *  - An object with a `_todo` key is rendered with <TodoNote />.
 *
 * Works in server and client components (no hooks).
 */
import type { ElementType, ReactNode } from "react";
import { brand, domain, money, platform, priceFrom } from "./site";
import { labels } from "./labels";

export type TextSegment = { text: string; placeholder: boolean };

const TOKEN = /\{([a-zA-Z0-9_.]+)\}/g;
const prefix = platform.placeholderPrefix;

const context: Record<string, unknown> = {
  brand,
  domain,
  platform,
  price: { from: money(priceFrom) },
};

function lookup(path: string): unknown {
  return path.split(".").reduce<unknown>(
    (node, key) => (node && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined),
    context,
  );
}

export function isPlaceholder(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trimStart().startsWith(prefix);
}

function stripPrefix(value: string): string {
  return value.trimStart().slice(prefix.length).trim();
}

/** Resolves a config template into segments; placeholder parts are flagged. */
export function resolveSegments(template: string | null | undefined, depth = 0): TextSegment[] {
  if (template == null) return [];
  const whole = isPlaceholder(template);
  const body = whole ? stripPrefix(template) : template;
  const segments: TextSegment[] = [];
  let last = 0;

  for (const match of body.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ text: body.slice(last, index), placeholder: whole });
    const value = lookup(match[1]);
    if (typeof value === "string" || typeof value === "number") {
      const inner = depth < 4 ? resolveSegments(String(value), depth + 1) : [{ text: String(value), placeholder: false }];
      segments.push(...inner.map((segment) => ({ ...segment, placeholder: segment.placeholder || whole })));
    } else {
      // Unknown token: keep it visible so the founder sees the broken reference.
      segments.push({ text: match[0], placeholder: true });
    }
    last = index + match[0].length;
  }
  if (last < body.length) segments.push({ text: body.slice(last), placeholder: whole });

  return segments.reduce<TextSegment[]>((merged, segment) => {
    const previous = merged[merged.length - 1];
    if (previous && previous.placeholder === segment.placeholder) previous.text += segment.text;
    else if (segment.text) merged.push({ ...segment });
    return merged;
  }, []);
}

export function resolveText(template: string | null | undefined): { text: string; isPlaceholder: boolean } {
  const segments = resolveSegments(template);
  return {
    text: segments.map((segment) => segment.text).join(""),
    isPlaceholder: segments.some((segment) => segment.placeholder),
  };
}

/** Plain string for metadata, attributes and aria labels (no markup, no prefix). */
export function plainText(template: string | null | undefined): string {
  return resolveText(template).text;
}

/** Visible mark for unfinished config; use it when the raw placeholder text would confuse. */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <mark className="placeholder" title={labels.placeholderTitle}>
      {children}
    </mark>
  );
}

/** Renders resolved config text; unfinished parts are visibly marked. */
export function Text({ value, as }: { value: string | null | undefined; as?: ElementType }) {
  const segments = resolveSegments(value);
  const content = segments.map((segment, index) =>
    segment.placeholder ? <Placeholder key={index}>{segment.text}</Placeholder> : segment.text,
  );
  if (!as) return <>{content}</>;
  const Tag = as;
  return <Tag>{content}</Tag>;
}

/** Small badge for `_todo` notes in config objects. Renders nothing when there is no note. */
export function TodoNote({ note }: { note?: string | null }) {
  if (!note) return null;
  return (
    <span className="lp-todo" role="note" title={labels.placeholderTitle}>
      <b>{labels.todoBadge}</b> {note}
    </span>
  );
}
