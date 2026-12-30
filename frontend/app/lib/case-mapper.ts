import type { ApiCase, ApiHistory } from "./api";
import type { CaseItem, Role, Status } from "./case-model";
import { brand } from "../platform/site";
import { workspaceLabels } from "../platform/workspace-labels";

const { events } = workspaceLabels;

const eventByStatus: Record<string, string> = {
  PENDING_REVIEW: events.submitted,
  PUBLISHED: events.published,
  CLAIMED: events.claimed,
  AWAITING_PAYMENT: events.chosen,
  PAID: events.paid,
  IN_REVIEW: events.inReview,
  NEEDS_INFORMATION: events.informationNeeded,
  AWAITING_INFORMATION_PAYMENT: events.feeAccepted,
  ANSWER_SUBMITTED: events.submittedAnswer,
  DELIVERED: events.delivered,
  REFERRED: events.referred,
};

/** The customer reads plain words; experts and admins see the recorded reason. */
function historyLabel(entry: ApiHistory, role: Role): string {
  if (role !== "customer") return entry.reason;
  if (entry.from_status === "PENDING_REVIEW" && entry.to_status === "PENDING_REVIEW") return events.structureConfirmed;
  if (entry.from_status === "AWAITING_INFORMATION_PAYMENT" && entry.to_status === "IN_REVIEW") return events.extraPaid;
  return eventByStatus[entry.to_status] ?? entry.reason;
}

export function apiCaseToItem(item: ApiCase, role: Role = "customer"): CaseItem {
  const source = item.sources[0];
  const review = item.reviews.at(-1);
  const dateFormat = new Intl.DateTimeFormat(brand.locale, { dateStyle: "medium", timeStyle: "short" });
  return {
    id: item.public_code,
    backendId: item.id,
    title: item.title,
    category: item.category,
    topicId: item.topic_id,
    tags: item.specialization_tags,
    summary: item.summary,
    facts: item.facts.map((fact) => fact.value),
    clientType: item.client_type,
    intakeSummary: item.intake_summary,
    complexity: item.complexity,
    minutes: workspaceLabels.minutes(item.estimated_minutes_min, item.estimated_minutes_max),
    fee: item.offered_fee_cents / 100,
    deadline: item.deadline_label,
    missing: item.issues.filter((issue) => issue.resolution_status !== "RESOLVED").length,
    // The server scores a match per claim; without a claim there is no score.
    match: Math.max(0, ...item.claims.map((claim) => claim.match_score)),
    status: item.status as Status,
    // confirm-structure marks every fact as confirmed, and nothing else does.
    structureConfirmed: item.facts.length > 0 && item.facts.every((fact) => fact.customer_confirmation === "CONFIRMED"),
    customerQuestion: item.concrete_question,
    anonymizedCustomerQuestion: item.concrete_question,
    aiAnswer: item.ai_answer,
    externalAi: item.external_ai_answer || undefined,
    anonymizedExternalAi: item.external_ai_answer || undefined,
    source: source?.citation || source?.title || workspaceLabels.noSource,
    sourceType: source ? (workspaceLabels.sourceTypes[source.source_type] ?? source.source_type) : workspaceLabels.sourceUnchecked,
    claims: item.claims,
    paymentStatus: item.payment?.status,
    finalAnswer: review?.final_answer,
    answerTemplate: item.answer_template,
    answerSections: review?.answer_sections ?? [],
    route: item.route,
    routeReason: item.route_reason,
    referral: item.referral,
    selfHelp: item.self_help,
    originalDescription: item.original_description || undefined,
    anonymizedDescription: item.anonymized_description,
    attachments: item.attachments.map((attachment) => ({
      id: attachment.id,
      remoteId: attachment.id,
      name: attachment.original_name,
      size: attachment.size_bytes,
      type: attachment.content_type,
    })),
    informationRequests: item.information_requests,
    history: item.history
      .slice()
      .reverse()
      .map((entry) => ({ label: historyLabel(entry, role), date: dateFormat.format(new Date(entry.created_at)) })),
  };
}
