/** What a case's status means for each role: label, group, next step and decision. */
import type { ApiInformationRequest } from "../lib/api";
import type { CaseItem, Role, Status } from "../lib/case-model";
import { domain, money } from "../platform/site";
import { workspaceLabels } from "../platform/workspace-labels";

const { dashboard, decision, nextStep, status: statusText } = workspaceLabels;

export { statusText };

const toCents = (euros: number) => Math.round(euros * 100);

export const vatLabel = domain.pricing.vatIncluded ? workspaceLabels.vat.included : workspaceLabels.vat.excluded;

export function feeText(item: CaseItem): string {
  return item.fee > 0 ? money(toCents(item.fee)) : workspaceLabels.toBeDetermined;
}

/** Referred: no price, no payment, no publication. */
export const isReferred = (item: CaseItem) => item.status === "REFERRED" || item.route === "OUT_OF_SCOPE";

/** The customer still has to approve the facts and the anonymised text. */
export const needsStructureCheck = (item: CaseItem) =>
  item.status === "PENDING_REVIEW" && !item.structureConfirmed && !isReferred(item);

export const isFreeRoute = (item: CaseItem) => item.route === "FREE" && needsStructureCheck(item);

export const canPublish = (item: CaseItem) =>
  item.status === "PENDING_REVIEW" && Boolean(item.structureConfirmed) && !isReferred(item);

export const canReview = (item: CaseItem) => item.status === "PAID" || item.status === "IN_REVIEW";

/**
 * The expert's own cases. Both sources only return this expert's claims: the
 * server hides other claims, and the demo has a single expert.
 */
export const isOwnAssignment = (item: CaseItem) => Boolean(item.claims?.length);

export const isClaimable = (item: CaseItem) =>
  (item.status === "PUBLISHED" || item.status === "CLAIMED") && !isOwnAssignment(item);

export const requestsToDecide = (item: CaseItem): ApiInformationRequest[] =>
  item.informationRequests?.filter(({ status }) => status === "PENDING_PLATFORM_REVIEW") ?? [];

/** The request that must be settled before the expert can ask something else. */
export const openRequest = (item: CaseItem): ApiInformationRequest | undefined =>
  item.informationRequests?.find(({ status }) => status === "PENDING_PLATFORM_REVIEW" || status === "PENDING_CUSTOMER");

/** The customer sees a request only after the platform approved it. */
export function customerRequest(item: CaseItem): ApiInformationRequest | undefined {
  return item.informationRequests?.findLast(
    ({ status }) => status !== "PENDING_PLATFORM_REVIEW" && status !== "DECLINED",
  );
}

export const needsPlatformDecision = (item: CaseItem) => requestsToDecide(item).length > 0;

/** What the customer pays now, in cents: the fixed price or the agreed surcharge. */
export function dueCents(item: CaseItem): number {
  return item.status === "AWAITING_INFORMATION_PAYMENT"
    ? (customerRequest(item)?.approved_fee_delta_cents ?? 0)
    : toCents(item.fee);
}

const waitsForFeeConsent = (item: CaseItem) =>
  item.status === "NEEDS_INFORMATION" && customerRequest(item)?.status === "ANSWERED";

type GroupKey = keyof typeof dashboard.groups;

const groupByStatus: Record<Status, GroupKey> = {
  PENDING_REVIEW: "waiting",
  PUBLISHED: "published",
  CLAIMED: "found",
  AWAITING_PAYMENT: "payment",
  AWAITING_INFORMATION_PAYMENT: "payment",
  PAID: "review",
  IN_REVIEW: "review",
  NEEDS_INFORMATION: "review",
  ANSWER_SUBMITTED: "review",
  DELIVERED: "answered",
  REFERRED: "referred",
};

export function customerGroup(item: CaseItem): GroupKey {
  if (isReferred(item)) return "referred";
  if (isFreeRoute(item)) return "free";
  return needsStructureCheck(item) ? "check" : groupByStatus[item.status];
}

/** Before the customer's check the server status alone would be misleading. */
export function customerStatusLabel(item: CaseItem): string {
  const group = customerGroup(item);
  return group === "free" || group === "check" ? dashboard.groups[group] : statusText[item.status];
}

export const customerGroups = Object.entries(dashboard.groups) as Array<[GroupKey, string]>;

const attentionStatuses: Status[] = [
  "CLAIMED",
  "AWAITING_PAYMENT",
  "NEEDS_INFORMATION",
  "AWAITING_INFORMATION_PAYMENT",
  "DELIVERED",
];

export const needsCustomer = (item: CaseItem) =>
  !isReferred(item) && (needsStructureCheck(item) || attentionStatuses.includes(item.status));

export function nextStepForCase(item: CaseItem): string {
  if (isReferred(item)) return nextStep.REFERRED;
  if (isFreeRoute(item)) return nextStep.free;
  if (needsStructureCheck(item)) return nextStep.check;
  if (waitsForFeeConsent(item)) return nextStep.acceptFee;
  return nextStep[item.status];
}

export type DecisionAction = "check" | "continueToExpert" | "specialist" | "pay" | "information" | "acceptFee" | "answer" | "review" | "publish";
export type CaseDecision = { label: string; title: string; text: string; action?: DecisionAction };

function advisorDecision(item: CaseItem): CaseDecision {
  const copy = decision.advisor;
  if (isClaimable(item)) {
    const missing = workspaceLabels.missingFacts(item.missing);
    return { ...copy.claim, text: copy.claim.text(item.minutes, feeText(item), missing) };
  }
  if (canReview(item)) return { ...copy.review, action: "review" };
  switch (item.status) {
    case "CLAIMED":
      return copy.claimed;
    case "AWAITING_PAYMENT":
    case "AWAITING_INFORMATION_PAYMENT":
      return copy.payment;
    case "NEEDS_INFORMATION":
      return copy.information;
    case "DELIVERED":
      return copy.delivered;
    default:
      return copy.other;
  }
}

function adminDecision(item: CaseItem): CaseDecision {
  const copy = decision.admin;
  if (isReferred(item)) return copy.referred;
  if (needsStructureCheck(item)) return copy.unconfirmed;
  return canPublish(item) ? { ...copy.default, action: "publish" } : copy.default;
}

function customerDecision(item: CaseItem): CaseDecision {
  const copy = decision.customer;
  if (isReferred(item)) return copy.referred;
  if (isFreeRoute(item)) return { ...copy.free, action: "continueToExpert" };
  if (needsStructureCheck(item)) return { ...copy.check, action: "check" };
  if (waitsForFeeConsent(item)) return { ...copy.acceptFee, action: "acceptFee" };
  const price = `${money(dueCents(item))} ${vatLabel}`;
  switch (item.status) {
    case "PENDING_REVIEW":
      return copy.pending;
    case "PUBLISHED":
      return copy.published;
    case "CLAIMED":
      return { ...copy.claimed, action: "specialist" };
    case "AWAITING_PAYMENT":
      return { ...copy.payment, title: copy.payment.title(price), action: "pay" };
    case "AWAITING_INFORMATION_PAYMENT":
      return { ...copy.extraPayment, title: copy.extraPayment.title(price), action: "pay" };
    case "NEEDS_INFORMATION":
      return { ...copy.information, action: "information" };
    case "DELIVERED":
      return { ...copy.delivered, action: "answer" };
    default:
      return copy.review;
  }
}

export function caseDecision(item: CaseItem, role: Role): CaseDecision {
  if (role === "advisor") return advisorDecision(item);
  return role === "admin" ? adminDecision(item) : customerDecision(item);
}
