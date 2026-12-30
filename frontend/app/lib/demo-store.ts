/**
 * Single owner of browser storage for the static demo.
 *
 * The seed cases are built from config/demo/<domain>.json and the domain pack.
 * The storage key contains the brand and the domain version, so two brands
 * never mix and a changed pack starts from its own seed.
 */
import type { AnswerSection, AnswerTemplateField, ApiClaim, IntakeAnswer } from "./api";
import { anonymiseText } from "./anonymisation";
import type { CaseItem, Status } from "./case-model";
import { brand, domain, domainTopic, platform, siteConfig, topicById } from "../platform/site";
import { plainText } from "../platform/text";
import type { DemoCase, IntakeQuestion } from "../platform/types";
import { labels } from "../platform/labels";
import { sourceTypeLabel, workspaceLabels } from "../platform/workspace-labels";

/** Raise when the stored CaseItem shape changes. */
const SHAPE_VERSION = 2;
const STORAGE_KEY = `loper-demo:${brand.id}:${domain.id}@${domain.version}:v${SHAPE_VERSION}`;

export const DEMO_EXPERT_ID = "demo-expert";

/** Used when browser storage is blocked, so the demo still works on one page. */
let memory: CaseItem[] | null = null;

/** Core answer contract plus the extra fields the topic asks for. */
export function answerTemplateFor(topicId: string): AnswerTemplateField[] {
  const wanted = domainTopic(topicId)?.extraAnswerFields ?? [];
  const extras = wanted.flatMap((id) => domain.answerTemplate.extraFields.filter((field) => field.id === id));
  return [...platform.answerContract, ...extras].map(({ id, label, help }) => ({
    id,
    label: plainText(label),
    help: plainText(help),
  }));
}

const AUDIENCE_QUESTION_ID = "audience";
const UNKNOWN_ANSWER = "unknown";

function answerText(question: IntakeQuestion, answer: string): string {
  const option = question.options?.find(({ value }) => value === answer);
  if (option) return plainText(option.label);
  if (question.type === "yesno") {
    if (answer === "yes") return labels.intake.yes;
    if (answer === "no") return labels.intake.no;
  }
  const date = question.type === "date" ? new Date(`${answer}T12:00:00`) : null;
  if (date && !Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat(brand.locale, { dateStyle: "long" }).format(date);
  }
  return anonymiseText(answer);
}

/**
 * Answers to the pack's intake questions with readable labels, in pack order.
 * Same shape as the server's intake_summary: the audience is shown as client
 * type and "unknown" is left out.
 */
export function demoIntakeSummary(answers: Record<string, string>): IntakeAnswer[] {
  return domain.intakeQuestions.flatMap((question) => {
    const answer = answers[question.id]?.trim();
    if (!answer || answer === UNKNOWN_ANSWER || question.id === AUDIENCE_QUESTION_ID) return [];
    return [
      {
        id: question.id,
        label: plainText(question.label),
        value: answerText(question, answer),
        free_text: question.type === "text",
      },
    ];
  });
}

/** Turns text per section id into labelled sections, in template order. */
export function toAnswerSections(template: AnswerTemplateField[], texts: Record<string, string>): AnswerSection[] {
  return template.flatMap(({ id, label }) => (texts[id]?.trim() ? [{ id, label, text: texts[id].trim() }] : []));
}

export function composeAnswer(sections: AnswerSection[]): string {
  return sections.map(({ label, text }) => `${label}\n${text}`).join("\n\n");
}

export function demoClaim(item: Pick<CaseItem, "id" | "topicId" | "match">, message: string, selected = false): ApiClaim {
  const { expert } = domain.vocabulary;
  const topic = domainTopic(item.topicId)?.label;
  const now = new Date().toISOString();
  return {
    id: `demo-claim-${item.id}`,
    expert_id: DEMO_EXPERT_ID,
    expert_name: siteConfig.demo.expert.name,
    expert_specialisation: [expert.charAt(0).toUpperCase() + expert.slice(1), topic].filter(Boolean).join(" · "),
    // Fictional profile: no rating is invented or shown.
    expert_rating: null,
    status: selected ? "SELECTED" : "PENDING_CUSTOMER",
    match_score: item.match,
    message,
    created_at: now,
    selected_at: selected ? now : null,
  };
}

const WITHOUT_CLAIM: Status[] = ["PENDING_REVIEW", "PUBLISHED", "REFERRED"];

function toCaseItem(demo: DemoCase): CaseItem {
  const band = domain.pricing.bands[demo.band];
  const audience = domain.audiences.find(({ id }) => id === demo.answers[AUDIENCE_QUESTION_ID]);
  const answerTemplate = answerTemplateFor(demo.topic);
  const answerSections = toAnswerSections(answerTemplate, demo.answerSections ?? {});
  const route = demo.status === "REFERRED" ? "OUT_OF_SCOPE" : "EXPERT";
  const base = { id: demo.code, topicId: demo.topic, match: demo.match };
  return {
    ...base,
    title: demo.title,
    category: topicById(demo.topic)?.label ?? domain.name,
    tags: demo.tags,
    summary: demo.summary,
    facts: demo.facts,
    clientType: audience?.label ?? workspaceLabels.toBeDetermined,
    intakeSummary: demoIntakeSummary(demo.answers),
    complexity: workspaceLabels.complexity[demo.band],
    minutes: workspaceLabels.minutes(band.minutesMin, band.minutesMax),
    fee: band.feeCents / 100,
    deadline: domain.deadlines.defaultLabel,
    missing: demo.missing,
    status: demo.status,
    structureConfirmed: demo.status !== "PENDING_REVIEW",
    customerQuestion: demo.question,
    aiAnswer: demo.aiAnswer,
    externalAi: demo.externalAi,
    source: demo.source.title,
    sourceType: sourceTypeLabel(demo.source.type),
    history: demo.history,
    claims: WITHOUT_CLAIM.includes(demo.status)
      ? []
      : [demoClaim(base, siteConfig.demo.examples.claimMessage, demo.status !== "CLAIMED")],
    answerTemplate,
    answerSections,
    finalAnswer: answerSections.length > 0 ? composeAnswer(answerSections) : undefined,
    route,
    routeReason: plainText(platform.routes[route].description),
    referral: null,
    selfHelp: null,
  };
}

/** The untouched seed of the active brand. */
export function demoCases(): CaseItem[] {
  return siteConfig.demo.cases.map(toCaseItem);
}

function isCaseItem(value: unknown): value is CaseItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<CaseItem>;
  return (
    [item.id, item.title, item.category, item.topicId, item.summary, item.customerQuestion].every(
      (field) => typeof field === "string",
    ) &&
    typeof item.fee === "number" &&
    typeof item.status === "string" &&
    item.status in workspaceLabels.status &&
    typeof item.route === "string" &&
    item.route in platform.routes &&
    [item.tags, item.facts, item.history, item.intakeSummary, item.answerTemplate, item.answerSections].every(Array.isArray)
  );
}

export function loadDemoCases(): CaseItem[] {
  if (typeof window === "undefined") return demoCases();
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    const items = Array.isArray(parsed) ? parsed.filter(isCaseItem) : [];
    if (items.length > 0) return items;
  } catch {
    // Blocked or malformed storage: fall through to the last known state.
  }
  return memory ?? demoCases();
}

export function saveDemoCases(cases: CaseItem[]): CaseItem[] {
  memory = cases;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        // A File cannot be stored; the demo keeps only name, size and type.
        JSON.stringify(cases, (key, value) => (key === "file" ? undefined : value)),
      );
    } catch {
      // Storage full or blocked: the in-memory copy keeps this page working.
    }
  }
  return cases;
}

export function addDemoCase(item: CaseItem): CaseItem[] {
  return saveDemoCases([item, ...loadDemoCases().filter(({ id }) => id !== item.id)]);
}

export function resetDemoCases(): CaseItem[] {
  memory = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored that can be removed.
  }
  return demoCases();
}

/** Next free, recognisably fictional code, e.g. "XX-DEMO-3". */
export function nextDemoCode(): string {
  const prefix = `${domain.casePrefix}-DEMO-`;
  const used = loadDemoCases()
    .filter(({ id }) => id.startsWith(prefix))
    .map(({ id }) => Number(id.slice(prefix.length)) || 0);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}
