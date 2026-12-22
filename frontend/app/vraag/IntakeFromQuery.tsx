"use client";
import { useSearchParams } from "next/navigation";
import { IntakeForm } from "../platform/components/IntakeForm";

/** Reads ?onderwerp=<topic-id> on the client (static export) and preselects that topic. */
export function IntakeFromQuery() {
  const topicId = useSearchParams().get("onderwerp");
  return <IntakeForm key={topicId || "none"} initialTopicId={topicId} />;
}
