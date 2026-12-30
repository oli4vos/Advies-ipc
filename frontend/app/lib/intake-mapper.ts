/**
 * Translation between the generic intake screen and the API.
 *
 *  - intakeToCaseInput: screen form -> CaseInput for POST /cases
 *  - apiCaseToIntakeResult: ApiCase -> route-check result shown after submit
 *  - toDemoCase: the same question as a workspace case of the static demo
 *  - demoIntakeResult: the same demo case as a route-check result
 */
import type { ApiCase, CaseInput } from "./api";
import { anonymiseText } from "./anonymisation";
import type { CaseItem, UploadedAttachment } from "./case-model";
import { demoSharedFields } from "./demo-cases";
import { answerTemplateFor, demoIntakeSummary } from "./demo-store";
import { domain, domainTopic, platform, priceBands, priceFrom, topicById } from "../platform/site";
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
export function intakeTexts(values: IntakeFormValues, attachments: UploadedAttachment[]): string[] {
  const textAnswers = domain.intakeQuestions
    .filter((question) => question.type === "text")
    .map((question) => values.answers[question.id] || "");
  return [values.situation, values.question, values.externalAi, ...textAnswers, ...attachments.map(({ name }) => name)];
}

const anonymise = (text: string) => anonymiseText(text.trim());

/**
 * Fictional workspace case for the static demo. The route follows the keyword
 * rules of the domain pack; price and orientation are fixed config values.
 */
export function toDemoCase(values: IntakeFormValues, attachments: UploadedAttachment[], code: string): CaseItem {
  const topic = domainTopic(values.topicId);
  const audience = domain.audiences.find(({ id }) => id === values.answers[AUDIENCE_QUESTION_ID]);
  const situation = anonymise(values.situation);
  // Same amount as the "vanaf" price on the result page.
  const band = priceBands.find(({ feeCents }) => feeCents === priceFrom) ?? priceBands[0];
  const answers = Object.fromEntries(
    Object.entries(values.answers).map(([id, value]) => [id, anonymise(value)]),
  );
  const externalAi = anonymise(values.externalAi);
  const shared = demoSharedFields(
    { text: situation, question: anonymise(values.question), externalAi, answers: {} },
    demoIntakeSummary(answers),
    values.topicId,
  );
  const referred = shared.route === "OUT_OF_SCOPE";
  return {
    id: code,
    ...shared,
    category: plainText(topicById(values.topicId)?.label ?? platform.unknownTopic.label),
    topicId: values.topicId,
    tags: [],
    clientType: audience ? plainText(audience.label) : workspaceLabels.toBeDetermined,
    complexity: workspaceLabels.toBeDetermined,
    minutes: workspaceLabels.minutes(band.minutesMin, band.minutesMax),
    fee: band.feeCents / 100,
    deadline: plainText(domain.deadlines.defaultLabel),
    // The server also reports at least one open point: a specialist must verify the facts.
    missing: 1,
    match: 0,
    status: referred ? "REFERRED" : "PENDING_REVIEW",
    structureConfirmed: false,
    aiAnswer: plainText(topic?.orientation || domain.orientation.defaultText),
    // Name and size only: the demo never stores a file.
    attachments: attachments.map(({ id, name, size, type, sharedWithExpert }) => ({ id, name, size, type, sharedWithExpert })),
    source: topic ? plainText(topic.source.title) : workspaceLabels.noSource,
    sourceType: topic ? sourceTypeLabel(plainText(topic.source.type)) : workspaceLabels.sourceUnchecked,
    history: [{ label: referred ? workspaceLabels.events.referred : workspaceLabels.events.submitted, date: workspaceLabels.justNow }],
    claims: [],
    answerTemplate: answerTemplateFor(values.topicId),
    answerSections: [],
    originalDescription: situation,
    originalExternalAi: externalAi || undefined,
  };
}

/** The new demo case as shown on the result page. */
export function demoIntakeResult(item: CaseItem): IntakeResult {
  const { id, topicId, route, routeReason, referral, selfHelp, aiAnswer } = item;
  return {
    mode: "demo",
    caseCode: id,
    caseId: null,
    failedUploads: [],
    topicId,
    route,
    routeReason,
    referral,
    selfHelp,
    missing: [],
    orientation: aiAnswer,
    feeCents: null,
    feeFromCents: route === "EXPERT" ? priceFrom : null,
  };
}
