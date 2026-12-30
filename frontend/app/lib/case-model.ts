import type { AnswerSection, AnswerTemplateField, ApiCase, LabelledValue } from "./api";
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
  intakeSummary: LabelledValue[];
  complexity: string;
  minutes: string;
  fee: number;
  deadline: string;
  missing: number;
  match: number;
  status: Status;
  /** The customer approved the facts and the anonymised text; undefined when unknown. */
  structureConfirmed?: boolean;
  customerQuestion: string;
  aiAnswer: string;
  externalAi?: string;
  anonymizedCustomerQuestion?: string;
  anonymizedExternalAi?: string;
  attachments?: UploadedAttachment[];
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
