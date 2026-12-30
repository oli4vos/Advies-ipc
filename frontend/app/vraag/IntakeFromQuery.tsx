"use client";
import { useSearchParams } from "next/navigation";
import { IntakeForm, RESULT_PARAM } from "../platform/components/IntakeForm";

/** Reads ?onderwerp=<topic-id> on the client (static export) and preselects that topic. */
export function IntakeFromQuery() {
  const params = useSearchParams();
  const topicId = params.get("onderwerp");
  return <IntakeForm key={topicId || "none"} initialTopicId={topicId} resultInUrl={params.has(RESULT_PARAM)} />;
}
