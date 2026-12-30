/**
 * State changes of the static demo, as pure functions on one case.
 *
 * They mirror the server's workflow closely enough to walk through the
 * product. The server stays the authority: nothing here runs in API mode.
 */
import type { ApiInformationRequest, ReviewInput } from "./api";
import type { CaseItem, Status } from "./case-model";
import { composeAnswer, DEMO_EXPERT_ID, demoClaim, toAnswerSections } from "./demo-store";
import { domain, siteConfig } from "../platform/site";
import { workspaceLabels } from "../platform/workspace-labels";

const { events, information } = workspaceLabels;
const SUMMARY_CHARS = 500;
const TITLE_CHARS = 90;

const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 3).trimEnd()}...` : text);

function advance(item: CaseItem, status: Status, label: string, changes: Partial<CaseItem> = {}): CaseItem {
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

/** The customer's edit must also reach every field that experts see. */
function anonymisedFields(item: CaseItem, text: string): Partial<CaseItem> {
  const previous = item.anonymizedDescription || item.summary;
  if (text === previous) return { anonymizedDescription: text };
  const titleWasDerived = previous.startsWith(item.title.replace(/\.{3}$/, ""));
  return {
    anonymizedDescription: text,
    summary: shorten(text, SUMMARY_CHARS),
    facts: [text],
    ...(titleWasDerived ? { title: shorten(text, TITLE_CHARS) } : {}),
  };
}

export const demoTransitions = {
  confirmStructure: (item: CaseItem, text: string) =>
    advance(item, "PENDING_REVIEW", events.structureConfirmed, {
      ...anonymisedFields(item, text),
      structureConfirmed: true,
    }),

  /** Same guard as the server: only a confirmed, in-scope question goes to experts. */
  publish: (item: CaseItem) =>
    item.status === "PENDING_REVIEW" && item.structureConfirmed && item.route !== "OUT_OF_SCOPE"
      ? advance(item, "PUBLISHED", events.published)
      : item,

  claim: (item: CaseItem, message: string) =>
    advance(item, "CLAIMED", events.claimed, { claims: [...(item.claims ?? []), demoClaim(item, message)] }),

  choose: (item: CaseItem, claimId: string) =>
    advance(item, "AWAITING_PAYMENT", events.chosen, {
      claims: item.claims?.map((claim) =>
        claim.id === claimId
          ? { ...claim, status: "SELECTED", selected_at: new Date().toISOString() }
          : { ...claim, status: "REJECTED" },
      ),
    }),

  pay: (item: CaseItem) =>
    item.status === "AWAITING_INFORMATION_PAYMENT"
      ? advance(item, "IN_REVIEW", events.extraPaid, {
          informationRequests: item.informationRequests?.map((request) =>
            request.status === "AWAITING_PAYMENT" ? { ...request, status: "PAYMENT_RECEIVED" } : request,
          ),
        })
      : advance(item, "PAID", events.paid),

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
    return advance(item, "NEEDS_INFORMATION", events.informationNeeded, { informationRequests: [...requests, request] });
  },

  answerInformation: (item: CaseItem, requestId: string, answer: string) =>
    advance(
      item,
      "NEEDS_INFORMATION",
      events.informationAnswered,
      changeRequest(item, requestId, {
        status: "ANSWERED",
        customer_answer: answer,
        answered_at: new Date().toISOString(),
      }),
    ),

  acceptFee: (item: CaseItem, requestId: string) =>
    advance(
      item,
      "AWAITING_INFORMATION_PAYMENT",
      events.feeAccepted,
      changeRequest(item, requestId, { status: "AWAITING_PAYMENT", accepted_at: new Date().toISOString() }),
    ),

  decideInformation: (item: CaseItem, requestId: string, approve: boolean, feeCents: number) =>
    approve
      ? advance(
          item,
          "NEEDS_INFORMATION",
          events.informationNeeded,
          changeRequest(item, requestId, { status: "PENDING_CUSTOMER", approved_fee_delta_cents: feeCents }),
        )
      : { ...item, ...changeRequest(item, requestId, { status: "DECLINED" }) },

  review: (item: CaseItem, input: ReviewInput) => {
    const answerSections = toAnswerSections(item.answerTemplate, input.answer_sections);
    return advance(item, "DELIVERED", events.delivered, {
      answerSections,
      finalAnswer: composeAnswer(answerSections),
    });
  },
};
