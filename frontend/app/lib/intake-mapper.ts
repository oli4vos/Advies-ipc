/**
 * Translation between the generic intake screen and the API.
 *
 *  - intakeToCaseInput: screen form -> CaseInput for POST /cases
 *  - apiCaseToIntakeResult: ApiCase -> route-check result shown after submit
 *  - toDemoCase: the same question as a workspace case of the static demo
 *  - demoIntakeResult: static demo preview, built ONLY from config (no rules)
 */
import type { ApiCase, CaseInput } from "./api";
import { anonymiseText, findSensitiveData } from "./anonymisation";
import type { CaseItem, UploadedAttachment } from "./case-model";
import { answerTemplateFor, demoIntakeSummary } from "./demo-store";
import { domain, domainTopic, platform, priceBands, priceFrom, topicById } from "../platform/site";
import { labels } from "../platform/labels";
import { plainText } from "../platform/text";
import { sourceTypeLabel, workspaceLabels } from "../platform/workspace-labels";
import type { RouteId } from "../platform/types";

/** Intake question id that carries the audience (domain packs use this id by convention). */
export const AUDIENCE_QUESTION_ID = "audience";

export type IntakeFormValues = {
  topicId: string;
  situation: string;
  question: string;
  externalAi: string;
  answers: Record<string, string>;
};

export type FailedUpload = { attachment: UploadedAttachment; reason: string };

export type IntakeResult = {
  mode: "api" | "demo";
  caseCode: string | null;
  /** Server id of the created case; needed to retry a failed upload. */
  caseId: string | null;
  /** Documents that were not stored, although the case itself was created. */
  failedUploads: FailedUpload[];
  topicId: string;
  route: RouteId;
  routeReason: string;
  referral: string | null;
  selfHelp: { label: string; url: string } | null;
  missing: string[];
  orientation: string;
  /** Fixed fee offered by the server, in cents. */
  feeCents: number | null;
  /** Demo only: lowest band of the domain pack ("vanaf"). */
  feeFromCents: number | null;
};

export function intakeToCaseInput(values: IntakeFormValues): CaseInput {
  const situation = values.situation.trim();
  const question = values.question.trim();
  const answers = Object.fromEntries(
    Object.entries(values.answers).filter(([, value]) => value.trim().length > 0),
  );
  const audience = answers[AUDIENCE_QUESTION_ID];
  return {
    title: (question || situation).slice(0, 120),
    description: situation,
    question,
    category: values.topicId || platform.unknownTopic.id,
    external_ai_answer: values.externalAi.trim(),
    ...(audience ? { audience } : {}),
    intake_answers: answers,
  };
}

const ROUTES: RouteId[] = ["FREE", "EXPERT", "OUT_OF_SCOPE"];

export function apiCaseToIntakeResult(item: ApiCase): IntakeResult {
  const route: RouteId = ROUTES.includes(item.route) ? item.route : "EXPERT";
  return {
    mode: "api",
    caseCode: item.public_code || null,
    caseId: item.id,
    failedUploads: [],
    topicId: item.topic_id || item.category,
    route,
    routeReason: item.route_reason || "",
    referral: item.referral ?? null,
    selfHelp: item.self_help ?? null,
    missing: (item.issues || [])
      .filter((issue) => issue.issue_type === "MISSING_FACT" && issue.resolution_status !== "RESOLVED")
      .map((issue) => issue.description),
    orientation: item.ai_answer || "",
    feeCents: route === "EXPERT" && item.offered_fee_cents > 0 ? item.offered_fee_cents : null,
    feeFromCents: null,
  };
}

/** Everything the customer typed or named, for the check on recognisable data. */
export function intakeText(values: IntakeFormValues, attachments: UploadedAttachment[]): string {
  const textAnswers = domain.intakeQuestions
    .filter((question) => question.type === "text")
    .map((question) => values.answers[question.id] || "");
  return [values.situation, values.question, values.externalAi, ...textAnswers, ...attachments.map(({ name }) => name)].join("\n");
}

/** Kinds of recognisable data in a text, without duplicates. */
export function sensitiveKinds(text: string): string[] {
  return [...new Set(findSensitiveData(text).map(({ label }) => label))];
}

const anonymise = (text: string) => anonymiseText(text.trim());

const SUMMARY_CHARS = 500;

/**
 * Fictional workspace case for the static demo. Route, price and orientation are
 * fixed config values: the browser does not judge the question.
 */
export function toDemoCase(values: IntakeFormValues, attachments: UploadedAttachment[], code: string): CaseItem {
  const route = domain.demo.previewRoute;
  const topic = domainTopic(values.topicId);
  const audience = domain.audiences.find(({ id }) => id === values.answers[AUDIENCE_QUESTION_ID]);
  const situation = anonymise(values.situation);
  const question = anonymise(values.question) || plainText(domain.orientation.defaultQuestion);
  const externalAi = anonymise(values.externalAi) || undefined;
  // Same amount as the "vanaf" price on the result page.
  const band = priceBands.find(({ feeCents }) => feeCents === priceFrom) ?? priceBands[0];
  const answers = Object.fromEntries(
    Object.entries(values.answers).map(([id, value]) => [id, anonymise(value)]),
  );
  return {
    id: code,
    title: (anonymise(values.question) || situation).slice(0, 120),
    category: plainText(topicById(values.topicId)?.label ?? platform.unknownTopic.label),
    topicId: values.topicId,
    tags: [],
    summary: situation.length > SUMMARY_CHARS ? `${situation.slice(0, SUMMARY_CHARS).trimEnd()}…` : situation,
    facts: [situation],
    clientType: audience ? plainText(audience.label) : workspaceLabels.toBeDetermined,
    intakeSummary: demoIntakeSummary(answers),
    complexity: workspaceLabels.toBeDetermined,
    minutes: workspaceLabels.minutes(band.minutesMin, band.minutesMax),
    fee: band.feeCents / 100,
    deadline: plainText(domain.deadlines.defaultLabel),
    // The server also reports at least one open point: a specialist must verify the facts.
    missing: 1,
    match: 0,
    status: "PENDING_REVIEW",
    structureConfirmed: false,
    customerQuestion: question,
    anonymizedCustomerQuestion: question,
    aiAnswer: demoOrientation(values.topicId),
    externalAi,
    anonymizedExternalAi: externalAi,
    // Name and size only: the demo never stores a file.
    attachments: attachments.map(({ id, name, size, type }) => ({ id, name, size, type })),
    source: topic ? plainText(topic.source.title) : workspaceLabels.noSource,
    sourceType: topic ? sourceTypeLabel(plainText(topic.source.type)) : workspaceLabels.sourceUnchecked,
    history: [{ label: workspaceLabels.events.submitted, date: workspaceLabels.justNow }],
    claims: [],
    answerTemplate: answerTemplateFor(values.topicId),
    answerSections: [],
    route,
    routeReason: demoRouteReason(values.topicId),
    referral: null,
    selfHelp: null,
    originalDescription: situation,
    anonymizedDescription: situation,
  };
}

function demoOrientation(topicId: string): string {
  return plainText(domainTopic(topicId)?.orientation || domain.orientation.defaultText);
}

/** The configured explanation belongs to the example topic; elsewhere it would be untrue. */
function demoRouteReason(topicId: string): string {
  return topicId === domain.demo.exampleTopic
    ? plainText(domain.demo.previewExplanation)
    : labels.intake.demoRouteReason;
}

/** Static preview for the public demo. Uses config text only; no triage logic. */
export function demoIntakeResult(topicId: string, caseCode: string): IntakeResult {
  const route = domain.demo.previewRoute;
  return {
    mode: "demo",
    caseCode,
    caseId: null,
    failedUploads: [],
    topicId,
    route,
    routeReason: demoRouteReason(topicId),
    referral: null,
    selfHelp: null,
    missing: [],
    orientation: demoOrientation(topicId),
    feeCents: null,
    feeFromCents: route === "EXPERT" ? priceFrom : null,
  };
}
