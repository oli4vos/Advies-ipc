/**
 * Contract for the central configuration in `/config`.
 *
 * The same files are validated by the Python backend
 * (`server/app/platform_config/models.py`). Keep both in step: a field added
 * here must be added there, and vice versa.
 *
 * Placeholder convention: a string starting with "TODO:" or an object with a
 * `_todo` key is unfinished content. It is rendered visibly as a placeholder
 * and listed by `npm run placeholders`.
 */

export type ConfigStatus = "ACTIVE" | "PARKED" | "TEMPLATE";
export type RouteId = "FREE" | "EXPERT" | "OUT_OF_SCOPE";
export type PriceBandId = "LOW" | "MEDIUM" | "HIGH";

/** Without `defaultBrand`: that is only read by the build, never by a screen. */
export type PlatformConfig = {
  schemaVersion: number;
  workingTitle: string;
  placeholderPrefix: string;
  answerContract: Array<{ id: string; label: string; help: string }>;
  routes: Record<RouteId, { label: string; description: string }>;
  unknownTopic: { id: string; label: string; situation: string; description: string };
  policies: Policy[];
  policyWarning: string;
};

export type PolicyId = "privacy" | "voorwaarden" | "kwaliteit";
export type Policy = {
  id: PolicyId;
  label: string;
  eyebrow: string;
  title: string;
  intro: string;
  sections: Array<{ title: string; text: string }>;
};

export type RequiredFact = { id: string; question: string; detectKeywords: string[] };

export type Topic = {
  id: string;
  label: string;
  situation: string;
  description: string;
  keywords: string[];
  audiences: string[];
  requiredFacts: RequiredFact[];
  extraAnswerFields: string[];
  orientation: string;
  source: { title: string; type: string; citation: string };
};

export type IntakeQuestion = {
  id: string;
  label: string;
  type: "choice" | "yesno" | "date" | "text";
  required: boolean;
  help?: string;
  options?: Array<{ value: string; label: string }>;
};

export type PriceBand = { label: string; feeCents: number; minutesMin: number; minutesMax: number };

export type DomainPack = {
  schemaVersion: number;
  id: string;
  version: string;
  status: ConfigStatus;
  name: string;
  casePrefix: string;
  _todo?: string;
  vocabulary: { question: string; expert: string; expertPlural: string; domainLabel: string };
  audiences: Array<{ id: string; label: string; description: string }>;
  topics: Topic[];
  intakeQuestions: IntakeQuestion[];
  triage: {
    /**
     * Applied by the server, and by app/lib/triage.ts in the static demo.
     * `alsoKeywords`: when filled, one of these must occur as well as one of
     * `keywords`. `exceptKeywords`: none of these may occur. Out of scope
     * always wins over free.
     */
    outOfScope: Array<{
      id: string;
      keywords: string[];
      alsoKeywords?: string[];
      exceptKeywords?: string[];
      reason: string;
      referral: string;
    }>;
    freeRoute: Array<{
      id: string;
      keywords: string[];
      alsoKeywords?: string[];
      exceptKeywords?: string[];
      reason: string;
      selfHelp: { label: string; url: string };
    }>;
    tags?: Array<{ label: string; keywords: string[] }>;
    complexitySignals: string[];
    complexityThresholds: { mediumChars: number; highChars: number; highSignals: number };
    urgencyKeywords: string[];
    informationNeedTerms: string[];
  };
  pricing: {
    currency: string;
    vatIncluded: boolean;
    _todo?: string;
    bands: Record<PriceBandId, PriceBand>;
    informationFee: { minCents: number; maxCents: number; perQuarterHourCents: number };
  };
  deadlines: { defaultLabel: string; urgentLabel: string };
  orientation: { defaultText: string; defaultQuestion: string; disclaimer: string };
  answerTemplate: { extraFields: Array<{ id: string; label: string; help: string }> };
  expertAdmission: {
    summary: string;
    reverificationMonths: number;
    requirements: Array<{ id: string; label: string; evidence: string; mandatory: boolean }>;
  };
  regulatory: Array<{ id: string; label: string; rule: string }>;
  demo: {
    exampleTopic: string;
    exampleSituation: string;
    exampleQuestion: string;
    /** Optional answers to intakeQuestions used by "Voorbeeld invullen". */
    exampleAnswers?: Record<string, string>;
    /** Reason shown in the static demo for `exampleTopic` when a specialist is recommended. */
    previewExplanation: string;
  };
};

/** Fictional workspace content for one domain (config/demo/<domain>.json). */
export type DemoCase = {
  code: string;
  topic: string;
  title: string;
  tags: string[];
  summary: string;
  facts: string[];
  /** Answers to the pack's intakeQuestions, by question id. */
  answers: Record<string, string>;
  band: PriceBandId;
  missing: number;
  match: number;
  status:
    | "PENDING_REVIEW" | "PUBLISHED" | "CLAIMED" | "AWAITING_PAYMENT"
    | "PAID" | "IN_REVIEW" | "DELIVERED" | "REFERRED";
  question: string;
  aiAnswer: string;
  externalAi?: string;
  source: { title: string; type: string };
  /** Required when status is DELIVERED: text per answer section id. */
  answerSections?: Record<string, string>;
  history: Array<{ label: string; date: string }>;
};

export type DemoPack = {
  schemaVersion: number;
  id: string;
  _todo?: string;
  expert: { name: string; initials: string; specialisms: string[]; preference: string };
  examples: {
    externalAi: string;
    informationQuestion: string;
    informationAnswer: string;
    claimMessage: string;
    reviewSections: Record<string, string>;
    reviewNotes: string;
  };
  cases: DemoCase[];
};

type Step = { title: string; text: string };

export type BrandConfig = {
  schemaVersion: number;
  id: string;
  status: ConfigStatus;
  primaryDomain: string;
  domains: string[];
  name: string;
  logoMark: string;
  tagline: string;
  url: string;
  locale: string;
  _todo?: string;
  theme: {
    colors: {
      ink: string;
      muted: string;
      line: string;
      paper: string;
      card: string;
      accent: string;
      positive: string;
      soft: string;
    };
    fontHeading: string;
    fontBody: string;
  };
  seo: { title: string; description: string };
  copy: {
    nav: { howItWorks: string; pricing: string; experts: string; ask: string; workspace: string };
    hero: {
      eyebrow: string;
      title: string;
      titleAccent: string;
      lead: string;
      primaryCta: string;
      secondaryCta: string;
      bullets: string[];
    };
    topics: { eyebrow: string; title: string; lead: string };
    howItWorks: { eyebrow: string; title: string; steps: Step[] };
    answer: { eyebrow: string; title: string; lead: string };
    pricing: { eyebrow: string; title: string; lead: string; footnote: string };
    trust: { eyebrow: string; title: string; items: Step[] };
    experts: { eyebrow: string; title: string; lead: string; cta: string };
    faq: { title: string; items: Array<{ q: string; a: string }> };
    intake: {
      eyebrow: string;
      title: string;
      lead: string;
      topicLabel: string;
      situationLabel: string;
      situationHelp: string;
      questionLabel: string;
      externalAiLabel: string;
      externalAiHelp: string;
      submit: string;
      example: string;
      resultTitle: string;
    };
    footer: { tagline: string };
  };
  legal: {
    entityName: string;
    kvk: string;
    intermediaryStatement: string;
    termsUrl: string;
    privacyUrl: string;
  };
  platformFee: { percentage: number; _todo?: string };
  links: { workspace: boolean; investors: boolean; partners: Array<{ label: string; href: string }> };
  demoNotice: string;
};

/** Everything the frontend needs for one rollout: one brand plus its domain packs. */
export type SiteConfig = {
  platform: PlatformConfig;
  brand: BrandConfig;
  domain: DomainPack;
  domains: DomainPack[];
  /** Fictional workspace content of the primary domain. */
  demo: DemoPack;
  /** Brand colours for text, darkened by the build where needed for enough contrast. */
  textColors: { accent: string; muted: string; positive: string };
};
