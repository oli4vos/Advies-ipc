import type { AnswerSection, AnswerTemplateField, ApiCase, IntakeAnswer } from "./api";
import type { RouteId } from "../platform/types";

export type Role = "customer" | "advisor" | "admin";

export type Status =
  | "PUBLISHED"
  | "CLAIMED"
  | "AWAITING_PAYMENT"
  | "AWAITING_INFORMATION_PAYMENT"
  | "NEEDS_INFORMATION"
  | "PAID"
  | "IN_REVIEW"
  | "ANSWER_SUBMITTED"
  | "DELIVERED"
  | "PENDING_REVIEW"
  | "REFERRED";

export type UploadedAttachment = {
  id: string;
  name: string;
  size: number;
  type: string;
  file?: File;
  remoteId?: string;
  /** The customer lets the chosen specialist read this document after payment. */
  sharedWithExpert?: boolean;
};

/** The texts the customer approves; exactly these versions go to specialists. */
export type SharedTexts = {
  text: string;
  question: string;
  /** Empty: not shared. */
  externalAi: string;
  /** Free-text intake answers, by question id. */
  answers: Record<string, string>;
};

export type CaseItem = {
  id: string;
  backendId?: string;
  title: string;
  /** Topic label for display. */
  category: string;
  /** Topic id from the domain pack, or the platform's unknown-topic id. */
  topicId: string;
  tags: string[];
  summary: string;
  facts: string[];
  clientType: string;
  /** Answers to the pack's intake questions, with labels resolved. */
  intakeSummary: IntakeAnswer[];
  complexity: string;
  minutes: string;
  fee: number;
  deadline: string;
  missing: number;
  match: number;
  status: Status;
  /** The customer approved the facts and the anonymised text; undefined when unknown. */
  structureConfirmed?: boolean;
  /** As shared with specialists: anonymised, and corrected by the customer. */
  customerQuestion: string;
  aiAnswer: string;
  /** As shared with specialists; undefined when there is none or it is not shared. */
  externalAi?: string;
  /** As supplied by the customer; never for specialists. */
  originalExternalAi?: string;
  attachments?: UploadedAttachment[];
  /** Documents that exist but were not shared with this viewer. */
  privateAttachments?: number;
  source: string;
  sourceType: string;
  history: { label: string; date: string }[];
  claims?: ApiCase["claims"];
  paymentStatus?: string;
  finalAnswer?: string;
  /** Sections the final answer must contain (core contract + topic extras). */
  answerTemplate: AnswerTemplateField[];
  /** Delivered answer per section; empty for answers from before the contract. */
  answerSections: AnswerSection[];
  route: RouteId;
  routeReason: string;
  referral: string | null;
  selfHelp: { label: string; url: string } | null;
  originalDescription?: string;
  anonymizedDescription?: string;
  informationRequests?: ApiCase["information_requests"];
};
