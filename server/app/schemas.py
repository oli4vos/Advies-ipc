import re
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


# NUL and unpaired surrogates: neither PostgreSQL nor a JSON answer can hold them.
UNSTORABLE = re.compile("[\x00\ud800-\udfff]")


def _is_unstorable(value: Any) -> bool:
    if isinstance(value, str):
        return UNSTORABLE.search(value) is not None
    if isinstance(value, dict):
        return any(_is_unstorable(item) for pair in value.items() for item in pair)
    return isinstance(value, list) and any(_is_unstorable(item) for item in value)


class RequestModel(BaseModel):
    """Base for every request body: refuses text that cannot be stored or returned."""

    @model_validator(mode="before")
    @classmethod
    def refuse_unstorable(cls, value: Any) -> Any:
        if _is_unstorable(value):
            raise ValueError("De tekst bevat een teken dat niet is toegestaan")
        return value


IntakeAnswers = dict[str, Annotated[str, Field(max_length=500)]]


class CaseCreate(RequestModel):
    title: str = Field(default="", max_length=240)
    description: str = Field(min_length=20, max_length=20_000)
    question: str = Field(default="", max_length=2_000)
    category: str = Field(default="Weet ik niet", max_length=80)
    tax_year: str = Field(default="Weet ik niet", max_length=16)
    client_type: str = Field(default="Weet ik niet", max_length=80)
    urgency: str = Field(default="Normaal", max_length=80)
    external_ai_answer: str = Field(default="", max_length=20_000)
    # Domain-pack intake. ``category`` carries a topic id (or "unknown");
    # answers are validated against the active pack's intakeQuestions.
    audience: str = Field(default="", max_length=64)
    intake_answers: IntakeAnswers = Field(default_factory=dict, max_length=20)

    @field_validator("title", "description", "question", "external_ai_answer")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class StructureConfirmation(RequestModel):
    """The texts a specialist may read, as checked by the customer.

    ``None`` (or an empty ``anonymized_text``) keeps the current, automatically
    anonymised value. An empty ``external_ai_answer`` means: do not share it.
    """

    anonymisation_confirmed: bool = False
    anonymized_text: str = Field(default="", max_length=20_000)
    question: str | None = Field(default=None, max_length=2_000)
    external_ai_answer: str | None = Field(default=None, max_length=20_000)
    intake_answers: IntakeAnswers | None = Field(default=None, max_length=20)

    @field_validator("anonymized_text", "question", "external_ai_answer")
    @classmethod
    def strip_texts(cls, value: str | None) -> str | None:
        return value.strip() if value else value


class FactRead(BaseModel):
    id: str
    label: str
    value: str
    source_type: str
    confidence: int
    customer_confirmation: str

    model_config = ConfigDict(from_attributes=True)


class IssueRead(BaseModel):
    id: str
    issue_type: str
    severity: str
    description: str
    resolution_status: str

    model_config = ConfigDict(from_attributes=True)


class SourceRead(BaseModel):
    title: str
    source_type: str
    citation: str
    version_or_date: str
    official: bool
    demo_only: bool

    model_config = ConfigDict(from_attributes=True)


class ProvenanceRead(BaseModel):
    entity_type: str
    entity_id: str
    entity_version: int
    origin_type: str
    creation_method: str
    schema_version: str
    content_hash: str
    ai_execution_id: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class HistoryRead(BaseModel):
    from_status: str | None
    to_status: str
    actor_type: str
    reason: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AIExecutionRead(BaseModel):
    id: str
    task_type: str
    provider: str
    model: str
    prompt_version: str
    input_snapshot_hash: str
    output_schema_version: str
    output_hash: str
    status: str

    model_config = ConfigDict(from_attributes=True)


class ClaimRead(BaseModel):
    id: str
    expert_id: str
    expert_name: str
    expert_specialisation: str
    # Invented demo values; ``None`` outside demo environments.
    expert_rating: float | None
    status: str
    match_score: int | None
    message: str
    created_at: datetime
    selected_at: datetime | None


class PaymentRead(BaseModel):
    id: str
    amount_cents: int
    status: str
    provider: str
    payment_type: str
    information_request_id: str | None
    created_at: datetime
    paid_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class ReviewItemRead(BaseModel):
    id: str
    ai_claim_id: str | None
    position: int
    dimension: str
    verdict: str
    comment: str

    model_config = ConfigDict(from_attributes=True)


class AnswerTemplateField(BaseModel):
    id: str
    label: str
    help: str

    model_config = ConfigDict(from_attributes=True)


class AnswerSectionRead(BaseModel):
    id: str
    label: str
    text: str


class IntakeSummaryItem(BaseModel):
    id: str
    label: str
    value: str
    free_text: bool


class ExpertReviewRead(BaseModel):
    id: str
    expert_id: str
    expert_name: str
    final_answer: str
    answer_sections: list[AnswerSectionRead]
    notes: str
    status: str
    created_at: datetime
    submitted_at: datetime
    items: list[ReviewItemRead]


class ReviewItemCreate(RequestModel):
    ai_claim_id: str | None = None
    dimension: str = Field(max_length=80)
    verdict: str = Field(max_length=40)
    comment: str = Field(default="", max_length=2_000)


class ExpertReviewCreate(RequestModel):
    # Text per section id of the case's answer template. Completeness and
    # length are checked in services/answer_contract.py, which knows the labels.
    answer_sections: dict[str, str]
    notes: str = Field(default="", max_length=5_000)
    items: list[ReviewItemCreate] = Field(default_factory=list, max_length=20)

    @field_validator("notes")
    @classmethod
    def strip_review_text(cls, value: str) -> str:
        return value.strip()


class ExpertRead(BaseModel):
    id: str
    display_name: str
    specialisation: str
    rating: float
    review_count: int
    active: bool


class ClaimCreate(RequestModel):
    expert_id: str | None = None
    message: str = Field(default="", max_length=500)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        return value.strip()


class InformationRequestRead(BaseModel):
    id: str
    expert_id: str
    expert_name: str
    status: str
    question: str
    rationale: str
    required_for_assessment: bool
    evaluation_origin: str
    evaluation_confidence: int
    proposed_fee_delta_cents: int
    approved_fee_delta_cents: int
    platform_decision_note: str
    platform_decided_at: datetime | None
    customer_answer: str
    created_at: datetime
    evaluated_at: datetime | None
    answered_at: datetime | None
    accepted_at: datetime | None


class InformationRequestCreate(RequestModel):
    question: str = Field(min_length=10, max_length=2_000)
    estimated_extra_minutes: int = Field(default=15, ge=5, le=120)

    @field_validator("question")
    @classmethod
    def strip_question(cls, value: str) -> str:
        return value.strip()


class InformationRequestDecision(RequestModel):
    approve: bool
    approved_fee_delta_cents: int = Field(default=0, ge=0, le=5_000)
    decision_note: str = Field(default="", max_length=2_000)

    @field_validator("decision_note")
    @classmethod
    def strip_decision_note(cls, value: str) -> str:
        return value.strip()


class InformationAnswerCreate(RequestModel):
    answer: str = Field(min_length=10, max_length=10_000)

    @field_validator("answer")
    @classmethod
    def strip_answer(cls, value: str) -> str:
        return value.strip()


class AttachmentRead(BaseModel):
    id: str
    original_name: str
    content_type: str
    size_bytes: int
    sha256: str | None
    scan_status: str
    shared_with_expert: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PlatformInfo(BaseModel):
    brand_id: str
    domain_pack_id: str
    domain_pack_version: str
    domain_status: str


class SelfHelpRead(BaseModel):
    label: str
    url: str


class CaseRead(BaseModel):
    id: str
    public_code: str
    title: str
    category: str
    specialization_tags: list[str]
    client_type: str
    tax_year: str
    urgency: str
    complexity: str
    estimated_minutes_min: int
    estimated_minutes_max: int
    offered_fee_cents: int
    deadline_label: str
    status: str
    brand_id: str
    domain_pack_id: str
    domain_pack_version: str
    topic_id: str
    route: str
    route_reason: str
    referral: str | None = None
    self_help: SelfHelpRead | None = None
    version: int
    created_at: datetime
    published_at: datetime | None
    summary: str
    concrete_question: str
    anonymized_description: str
    original_description: str | None = None
    # As confirmed for specialists; ``None`` when there is none or it is not shared.
    external_ai_answer: str | None = None
    # As supplied; like ``original_description`` never for specialists.
    original_external_ai_answer: str | None = None
    ai_answer: str
    facts: list[FactRead]
    issues: list[IssueRead]
    sources: list[SourceRead]
    provenance: list[ProvenanceRead]
    ai_executions: list[AIExecutionRead]
    history: list[HistoryRead]
    claims: list[ClaimRead]
    payment: PaymentRead | None
    reviews: list[ExpertReviewRead]
    information_requests: list[InformationRequestRead]
    attachments: list[AttachmentRead]
    # Documents the specialist cannot read, so they know something exists.
    private_attachment_count: int
    intake_summary: list[IntakeSummaryItem]
    answer_template: list[AnswerTemplateField]


class CaseListItem(BaseModel):
    id: str
    public_code: str
    title: str
    category: str
    specialization_tags: list[str]
    summary: str
    client_type: str
    tax_year: str
    complexity: str
    estimated_minutes_min: int
    estimated_minutes_max: int
    offered_fee_cents: int
    deadline_label: str
    missing_information_count: int
    status: str
    brand_id: str
    domain_pack_id: str
    domain_pack_version: str
    topic_id: str
    route: str
    route_reason: str
    referral: str | None = None
    self_help: SelfHelpRead | None = None
    created_at: datetime


class StatusCommandResult(BaseModel):
    case_id: str
    public_code: str
    status: str
    version: int
    message: str


class AnonymisationPreview(BaseModel):
    case_id: str
    original_text: str
    anonymized_text: str
    detected_entity_counts: dict[str, int]
    review_status: str


class AuditLogRead(BaseModel):
    id: str
    actor_type: str
    action: str
    object_type: str
    object_id: str
    metadata_json: dict
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


CaseStatus = Literal["PENDING_REVIEW", "PUBLISHED"]
