import type { ComponentPropsWithoutRef } from "react";
import { labels } from "../labels";

const SHOW_FROM = 0.9;

/** Textarea with the server's maximum length; the counter appears only when it matters. */
export function LimitedTextarea({
  value,
  max,
  ...props
}: Omit<ComponentPropsWithoutRef<"textarea">, "value" | "maxLength"> & { value: string; max: number }) {
  const left = Math.max(0, max - value.length);
  return (
    <>
      <textarea {...props} value={value} maxLength={max} />
      {value.length >= max * SHOW_FROM && (
        // Only the end is announced; a message on every key press would be noise.
        <small className="chars-left" role={left === 0 ? "status" : undefined}>
          {left === 0 ? labels.charsFull(max) : labels.charsLeft(left)}
        </small>
      )}
    </>
  );
}
