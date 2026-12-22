/**
 * Translation between the generic intake screen and the API.
 *
 *  - intakeToCaseInput: screen form -> CaseInput for POST /cases
 *  - apiCaseToIntakeResult: ApiCase -> route-check result shown after submit
 *  - demoIntakeResult: GitHub Pages preview, built ONLY from config (no rules)
 */
import type { ApiCase, CaseInput } from "./api";
import { domain, domainTopic, platform, priceFrom } from "../platform/site";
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

export type IntakeResult = {
  mode: "api" | "demo";
  caseCode: string | null;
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

/** Static preview for the public demo. Uses config text only; no triage logic. */
export function demoIntakeResult(topicId: string): IntakeResult {
  const route = domain.demo.previewRoute;
  return {
    mode: "demo",
    caseCode: null,
    topicId,
    route,
    routeReason: domain.demo.previewExplanation,
    referral: null,
    selfHelp: null,
    missing: [],
    orientation: domainTopic(topicId)?.orientation || domain.orientation.defaultText,
    feeCents: null,
    feeFromCents: route === "EXPERT" ? priceFrom : null,
  };
}
