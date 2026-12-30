import { labels } from "../platform/labels";
import { brand } from "../platform/site";

export type ApiFact = {
  id: string;
  label: string;
  value: string;
  source_type: string;
  confidence: number;
  customer_confirmation: string;
};

export type ApiIssue = {
  id: string;
  issue_type: string;
  severity: string;
  description: string;
  resolution_status: string;
};

export type ApiSource = {
  title: string;
  source_type: string;
  citation: string;
  version_or_date: string;
  official: boolean;
  demo_only: boolean;
};

export type ApiHistory = {
  from_status: string | null;
  to_status: string;
  actor_type: string;
  reason: string;
  created_at: string;
};

export type ApiClaim = {
  id: string;
  expert_id: string;
  expert_name: string;
  expert_specialisation: string;
  /** Null outside demo and test environments: scores are never invented for real experts. */
  expert_rating: number | null;
  status: string;
  match_score: number | null;
  message: string;
  created_at: string;
  selected_at: string | null;
};

export type ApiPayment = {
  id: string;
  amount_cents: number;
  status: string;
  provider: string;
  payment_type: string;
  information_request_id: string | null;
  created_at: string;
  paid_at: string | null;
};

export type ApiReviewItem = {
  id: string;
  ai_claim_id: string | null;
  position: number;
  dimension: string;
  verdict: string;
  comment: string;
};

/** Answer to an intake question; only free text can be corrected by the customer. */
export type IntakeAnswer = { label: string; value: string; id?: string; free_text?: boolean };
export type AnswerTemplateField = { id: string; label: string; help: string };
export type AnswerSection = { id: string; label: string; text: string };

export type ApiReview = {
  id: string;
  expert_id: string;
  expert_name: string;
  /** Composed by the server from answer_sections. */
  final_answer: string;
  answer_sections: AnswerSection[];
  notes: string;
  status: string;
  created_at: string;
  submitted_at: string;
  items: ApiReviewItem[];
};

export type ApiInformationRequest = {
  id: string;
  expert_id: string;
  expert_name: string;
  status: string;
  question: string;
  rationale: string;
  required_for_assessment: boolean;
  evaluation_origin: string;
  evaluation_confidence: number;
  proposed_fee_delta_cents: number;
  approved_fee_delta_cents: number;
  platform_decision_note: string;
  platform_decided_at: string | null;
  customer_answer: string;
  created_at: string;
  evaluated_at: string | null;
  answered_at: string | null;
  accepted_at: string | null;
};

export type ApiAttachment = {
  id: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  scan_status: string;
  shared_with_expert?: boolean;
  created_at: string;
};

export type ApiCase = {
  id: string;
  public_code: string;
  title: string;
  category: string;
  specialization_tags: string[];
  client_type: string;
  tax_year: string;
  urgency: string;
  complexity: string;
  estimated_minutes_min: number;
  estimated_minutes_max: number;
  offered_fee_cents: number;
  deadline_label: string;
  status: string;
  summary: string;
  concrete_question: string;
  anonymized_description: string;
  original_description: string | null;
  /** The version for specialists; null when there is none or it is not shared. */
  external_ai_answer: string | null;
  /** As supplied; null for specialists. */
  original_external_ai_answer: string | null;
  ai_answer: string;
  facts: ApiFact[];
  issues: ApiIssue[];
  sources: ApiSource[];
  history: ApiHistory[];
  claims: ApiClaim[];
  payment: ApiPayment | null;
  reviews: ApiReview[];
  information_requests: ApiInformationRequest[];
  attachments: ApiAttachment[];
  /** Documents the viewer may know about but not read. */
  private_attachment_count?: number;
  intake_summary: IntakeAnswer[];
  answer_template: AnswerTemplateField[];
  domain_pack_id: string;
  domain_pack_version: string;
  brand_id: string;
  topic_id: string;
  route: "FREE" | "EXPERT" | "OUT_OF_SCOPE";
  route_reason: string;
  referral: string | null;
  self_help: { label: string; url: string } | null;
};

export type CaseInput = {
  title: string;
  description: string;
  question: string;
  /** Topic id from the domain pack, or the platform's unknown-topic id. */
  category: string;
  /** Legacy tax-workspace fields; the generic intake leaves them to server defaults. */
  tax_year?: string;
  client_type?: string;
  urgency?: string;
  external_ai_answer: string;
  audience?: string;
  intake_answers?: Record<string, string>;
};

export type DemoRole = "customer" | "advisor" | "admin";

let currentDemoRole: DemoRole = "customer";

export function setDemoRole(role: DemoRole) {
  currentDemoRole = role;
}

function apiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  if (typeof window === "undefined") return null;
  return ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "/api/v1"
    : null;
}

export function hasLocalApi() {
  return apiBaseUrl() !== null;
}

/** One readable Dutch sentence for every failed response. */
async function failureText(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const detail: unknown = body?.detail;
  if (typeof detail === "string" && detail) return detail;
  // FastAPI reports invalid fields as a list of technical records.
  if (Array.isArray(detail)) return labels.api.invalidInput;
  return response.status >= 500 ? labels.api.serverError : labels.api.failed(response.status);
}

/** The only place that calls fetch: base URL, sign-in and errors are the same for every call. */
async function call(path: string, init?: RequestInit, role = currentDemoRole): Promise<Response> {
  const baseUrl = apiBaseUrl();
  if (!baseUrl) throw new Error(labels.api.notConfigured);
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer demo-${role}`, ...init?.headers },
  }).catch(() => {
    throw new Error(labels.api.unreachable);
  });
  if (!response.ok) throw new Error(await failureText(response));
  return response;
}

let brandCheck: Promise<void> | null = null;

/** Site and server must serve the same brand. Asked once; a failed check is tried again. */
function ensureSameBrand(): Promise<void> {
  brandCheck ??= call("/platform")
    .then((response) => response.json())
    .then((platform: { brand_id: string }) => {
      if (platform.brand_id !== brand.id) throw new Error(labels.api.brandMismatch);
    })
    .catch((error) => {
      brandCheck = null;
      throw error;
    });
  return brandCheck;
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  // The role of this moment: it may change while the brand is being checked.
  const role = currentDemoRole;
  await ensureSameBrand();
  return call(path, init, role);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  return response.json() as Promise<T>;
}

export async function createCase(input: CaseInput) {
  return request<ApiCase>("/cases", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadCaseAttachment(caseId: string, file: File, shareWithExpert: boolean) {
  const body = new FormData();
  body.append("file", file);
  body.append("share_with_expert", String(shareWithExpert));
  const response = await send(`/cases/${caseId}/attachments`, { method: "POST", body });
  return response.json() as Promise<ApiAttachment>;
}

export async function downloadCaseAttachment(caseId: string, attachmentId: string) {
  return (await send(`/cases/${caseId}/attachments/${attachmentId}`)).blob();
}

export async function getCase(caseId: string) {
  return request<ApiCase>(`/cases/${caseId}`);
}

export async function listCaseDetails() {
  const cases = await request<Array<{ id: string }>>("/cases");
  return Promise.all(cases.map((item) => getCase(item.id)));
}

export async function getJobboardCase(caseId: string) {
  return request<ApiCase>(`/jobboard/${caseId}`);
}

export async function listJobboardDetails() {
  const cases = await request<Array<{ id: string }>>("/jobboard");
  return Promise.all(cases.map((item) => getJobboardCase(item.id)));
}

/** What the customer approved. A field that is null or absent keeps its current value. */
export type StructureConfirmation = {
  anonymized_text: string;
  question?: string | null;
  /** An empty text means: do not share it. */
  external_ai_answer?: string | null;
  /** Free-text answers only, by question id. */
  intake_answers?: Record<string, string> | null;
};

export async function confirmCaseStructure(caseId: string, input: StructureConfirmation) {
  return request<ApiCase>(`/cases/${caseId}/confirm-structure`, {
    method: "POST",
    body: JSON.stringify({ anonymisation_confirmed: true, ...input }),
  });
}

export async function publishCase(caseId: string) {
  return request<ApiCase>(`/admin/cases/${caseId}/publish`, { method: "POST" });
}

export async function claimCase(caseId: string, message = "") {
  return request<ApiClaim>(`/cases/${caseId}/claims`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export async function selectClaim(caseId: string, claimId: string) {
  return request<ApiCase>(`/cases/${caseId}/claims/${claimId}/select`, {
    method: "POST",
  });
}

export async function payCase(caseId: string) {
  return request<ApiCase>(`/cases/${caseId}/pay`, { method: "POST" });
}

export async function requestInformation(
  caseId: string,
  question: string,
  estimated_extra_minutes = 15,
) {
  return request<ApiInformationRequest>(`/cases/${caseId}/information-requests`, {
    method: "POST",
    body: JSON.stringify({ question, estimated_extra_minutes }),
  });
}

export async function answerInformation(
  caseId: string,
  requestId: string,
  answer: string,
) {
  return request<ApiCase>(
    `/cases/${caseId}/information-requests/${requestId}/answer`,
    { method: "POST", body: JSON.stringify({ answer }) },
  );
}

export async function acceptInformationFee(caseId: string, requestId: string) {
  return request<ApiCase>(
    `/cases/${caseId}/information-requests/${requestId}/accept-fee`,
    { method: "POST" },
  );
}

export async function decideInformationRequest(
  caseId: string,
  requestId: string,
  approve: boolean,
  approvedFeeDeltaCents = 0,
) {
  return request<ApiCase>(
    `/admin/cases/${caseId}/information-requests/${requestId}/decision`,
    {
      method: "POST",
      body: JSON.stringify({
        approve,
        approved_fee_delta_cents: approvedFeeDeltaCents,
      }),
    },
  );
}

export type ReviewInput = {
  /** Text per section id of ApiCase.answer_template; every section is required. */
  answer_sections: Record<string, string>;
  notes: string;
  items: Array<{
    ai_claim_id?: string | null;
    dimension: string;
    verdict: string;
    comment: string;
  }>;
};

export async function submitReview(caseId: string, input: ReviewInput) {
  return request<ApiCase>(`/cases/${caseId}/review`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
