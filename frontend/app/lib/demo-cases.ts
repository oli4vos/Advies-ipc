/**
 * State changes of the static demo, as pure functions on one case.
 *
 * They mirror the server's workflow closely enough to walk through the
 * product. The server stays the authority: nothing here runs in API mode.
 */
import type { ApiInformationRequest, ReviewInput } from "./api";
import type { CaseItem, Role, SharedTexts, Status } from "./case-model";
import { routeFor } from "./triage";
import { composeAnswer, DEMO_EXPERT_ID, demoClaim, toAnswerSections } from "./demo-store";
import { domain, siteConfig } from "../platform/site";
import { labels } from "../platform/labels";
import { plainText } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";

const { events, information } = workspaceLabels;
const SUMMARY_CHARS = 500;
const TITLE_CHARS = 90;

const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 3).trimEnd()}...` : text);

/** Same guard as the server: an action that does not fit the status changes nothing. */
function advance(
  item: CaseItem,
  from: Status[],
  status: Status,
  label: string,
  changes: Partial<CaseItem> = {},
): CaseItem {
  if (!from.includes(item.status)) return item;
  return {
    ...item,
    ...changes,
    status,
    history: [{ label, date: workspaceLabels.justNow }, ...item.history],
  };
}

function changeRequest(item: CaseItem, requestId: string, changes: Partial<ApiInformationRequest>) {
  return {
    informationRequests: item.informationRequests?.map((request) =>
      request.id === requestId ? { ...request, ...changes } : request,
    ),
  };
}

const requestStatus = (item: CaseItem, requestId: string) =>
  item.informationRequests?.find(({ id }) => id === requestId)?.status;

/** The configured explanation belongs to the example topic; elsewhere it would be untrue. */
function expertReason(topicId: string): string {
  return topicId === domain.demo.exampleTopic
    ? plainText(domain.demo.previewExplanation)
    : labels.intake.expertReason(domain.vocabulary.expert);
}

/**
 * Every field that specialists read, and the route, built from the approved texts only. A
 * detail the customer removed can therefore not survive in a title or summary.
 */
export function demoSharedFields(
  { text, question, externalAi, answers }: SharedTexts,
  intakeSummary: CaseItem["intakeSummary"],
  topicId: string,
) {
  const situation = text.trim();
  const defaultQuestion = plainText(domain.orientation.defaultQuestion);
  const asked = question.trim() || defaultQuestion;
  const outcome = routeFor(domain.triage, situation, asked);
  return {
    ...outcome,
    routeReason: outcome.routeReason || expertReason(topicId),
    title: shorten(asked === defaultQuestion ? situation : asked, TITLE_CHARS),
    summary: shorten(situation, SUMMARY_CHARS),
    facts: [situation],
    customerQuestion: asked,
    externalAi: externalAi.trim() || undefined,
    anonymizedDescription: situation,
    intakeSummary: intakeSummary
      .map((entry) =>
        entry.free_text && entry.id && entry.id in answers ? { ...entry, value: answers[entry.id].trim() } : entry,
      )
      .filter(({ value }) => value),
  } satisfies Partial<CaseItem>;
}

const PAID: Status[] = ["PAID", "IN_REVIEW", "NEEDS_INFORMATION", "AWAITING_INFORMATION_PAYMENT", "ANSWER_SUBMITTED", "DELIVERED"];

/** The API answers per role; this does the same for the one stored demo case. */
export function demoView(item: CaseItem, role: Role): CaseItem {
  if (role !== "advisor") return item;
  const documents = item.attachments ?? [];
  const shared = documents.filter(({ sharedWithExpert }) => sharedWithExpert);
  return {
    ...item,
    originalDescription: undefined,
    originalExternalAi: undefined,
    attachments: PAID.includes(item.status)
      ? shared.map((document, index) => ({
          ...document,
          name: `${workspaceLabels.detail.neutralDocument(index + 1)}${document.name.match(/\.\w+$/)?.[0].toLowerCase() ?? ""}`,
        }))
      : [],
    privateAttachments: documents.length - shared.length,
  };
}

export const demoTransitions = {
  /** The edited text can show that the question must be referred after all. */
  confirmStructure: (item: CaseItem, shared: SharedTexts) => {
    const fields = demoSharedFields(shared, item.intakeSummary, item.topicId);
    const referred = fields.route === "OUT_OF_SCOPE";
    return advance(
      item,
      ["PENDING_REVIEW"],
      referred ? "REFERRED" : "PENDING_REVIEW",
      referred ? events.referred : events.structureConfirmed,
      { ...fields, structureConfirmed: true },
    );
  },

  /** Same guard as the server: only a confirmed, in-scope question goes to experts. */
  publish: (item: CaseItem) =>
    item.structureConfirmed && item.route !== "OUT_OF_SCOPE"
      ? advance(item, ["PENDING_REVIEW"], "PUBLISHED", events.published)
      : item,

  /** The demo has one specialist, who can respond once. */
  claim: (item: CaseItem, message: string) =>
    item.claims?.length
      ? item
      : advance(item, ["PUBLISHED", "CLAIMED"], "CLAIMED", events.claimed, { claims: [demoClaim(item, message)] }),

  choose: (item: CaseItem, claimId: string) =>
    advance(item, ["CLAIMED"], "AWAITING_PAYMENT", events.chosen, {
      claims: item.claims?.map((claim) =>
        claim.id === claimId
          ? { ...claim, status: "SELECTED", selected_at: new Date().toISOString() }
          : { ...claim, status: "REJECTED" },
      ),
    }),

  pay: (item: CaseItem) =>
    item.status === "AWAITING_INFORMATION_PAYMENT"
      ? advance(item, ["AWAITING_INFORMATION_PAYMENT"], "IN_REVIEW", events.extraPaid, {
          informationRequests: item.informationRequests?.map((request) =>
            request.status === "AWAITING_PAYMENT" ? { ...request, status: "PAYMENT_RECEIVED" } : request,
          ),
        })
      : advance(item, ["AWAITING_PAYMENT"], "PAID", events.paid),

  /** The demo skips the platform's review of the request and says so. */
  askInformation: (item: CaseItem, question: string) => {
    const now = new Date().toISOString();
    const { minCents, maxCents, perQuarterHourCents } = domain.pricing.informationFee;
    const feeCents = Math.min(maxCents, Math.max(minCents, perQuarterHourCents));
    const requests = item.informationRequests ?? [];
    const request: ApiInformationRequest = {
      id: `demo-information-${item.id}-${requests.length + 1}`,
      expert_id: DEMO_EXPERT_ID,
      expert_name: siteConfig.demo.expert.name,
      status: "PENDING_CUSTOMER",
      question,
      rationale: information.demoRationale,
      required_for_assessment: true,
      evaluation_origin: "DEMO",
      evaluation_confidence: 0,
      proposed_fee_delta_cents: feeCents,
      approved_fee_delta_cents: feeCents,
      platform_decision_note: information.demoDecision,
      platform_decided_at: now,
      customer_answer: "",
      created_at: now,
      evaluated_at: now,
      answered_at: null,
      accepted_at: null,
    };
    // The status change is also what keeps it to one open request at a time.
    return advance(item, ["PAID", "IN_REVIEW"], "NEEDS_INFORMATION", events.informationNeeded, {
      informationRequests: [...requests, request],
    });
  },

  answerInformation: (item: CaseItem, requestId: string, answer: string) =>
    requestStatus(item, requestId) !== "PENDING_CUSTOMER"
      ? item
      : advance(
          item,
          ["NEEDS_INFORMATION"],
          "NEEDS_INFORMATION",
          events.informationAnswered,
          changeRequest(item, requestId, {
            status: "ANSWERED",
            customer_answer: answer,
            answered_at: new Date().toISOString(),
          }),
        ),

  acceptFee: (item: CaseItem, requestId: string) =>
    requestStatus(item, requestId) !== "ANSWERED"
      ? item
      : advance(
          item,
          ["NEEDS_INFORMATION"],
          "AWAITING_INFORMATION_PAYMENT",
          events.feeAccepted,
          changeRequest(item, requestId, { status: "AWAITING_PAYMENT", accepted_at: new Date().toISOString() }),
        ),

  decideInformation: (item: CaseItem, requestId: string, approve: boolean, feeCents: number) => {
    if (requestStatus(item, requestId) !== "PENDING_PLATFORM_REVIEW") return item;
    if (!approve) return { ...item, ...changeRequest(item, requestId, { status: "DECLINED" }) };
    return advance(
      item,
      ["PAID", "IN_REVIEW"],
      "NEEDS_INFORMATION",
      events.informationNeeded,
      changeRequest(item, requestId, { status: "PENDING_CUSTOMER", approved_fee_delta_cents: feeCents }),
    );
  },

  review: (item: CaseItem, input: ReviewInput) => {
    const answerSections = toAnswerSections(item.answerTemplate, input.answer_sections);
    return advance(item, ["PAID", "IN_REVIEW"], "DELIVERED", events.delivered, {
      answerSections,
      finalAnswer: composeAnswer(answerSections),
    });
  },
};
