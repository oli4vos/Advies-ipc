"""Pydantic contract for the central configuration in ``/config``.

Mirrors ``frontend/app/platform/types.ts``. Files use camelCase keys; Python
uses snake_case attributes. Unknown keys are rejected so that a typo in a
config file fails loudly instead of being silently ignored.
"""

from datetime import date
from typing import Annotated, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

ConfigStatus = Literal["ACTIVE", "PARKED", "TEMPLATE"]
RouteId = Literal["FREE", "EXPERT", "OUT_OF_SCOPE"]
PriceBandId = Literal["LOW", "MEDIUM", "HIGH"]
PRICE_BANDS: tuple[str, ...] = get_args(PriceBandId)

# A blank keyword would match every text.
Keywords = list[Annotated[str, Field(pattern=r"\S")]]
# Lengths follow the database columns these texts are stored in, so a pack that
# loads can never fail on a customer's question.
Id = Annotated[str, Field(min_length=1, max_length=64)]
ShortLabel = Annotated[str, Field(min_length=1, max_length=80)]
Version = Annotated[str, Field(min_length=1, max_length=16)]
HexColor = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]

# Conventions shared by every domain pack and the frontend intake mapper.
AUDIENCE_QUESTION_ID = "audience"
UNKNOWN_ANSWER = "unknown"
YES_NO_LABELS = {"yes": "Ja", "no": "Nee"}


def parse_intake_date(value: str) -> date | None:
    """Parse a ``YYYY-MM-DD`` intake answer; ``None`` when it is not a date."""

    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


class ConfigModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid", frozen=True)


class Todo(ConfigModel):
    """Mixin for objects that may carry an ``_todo`` placeholder note."""

    todo: str | None = Field(default=None, alias="_todo")


# --- platform -----------------------------------------------------------------


class AnswerSection(ConfigModel):
    id: str
    label: str
    help: str


class RouteCopy(ConfigModel):
    label: str
    description: str


class UnknownTopic(ConfigModel):
    id: str
    label: str
    situation: str
    description: str


class PolicySection(ConfigModel):
    title: str
    text: str


class Policy(ConfigModel):
    id: Literal["privacy", "voorwaarden", "kwaliteit"]
    label: str
    eyebrow: str
    title: str
    intro: str
    sections: list[PolicySection] = Field(min_length=1)


class PlatformConfig(ConfigModel):
    schema_version: int
    working_title: str
    default_brand: str
    placeholder_prefix: str
    answer_contract: list[AnswerSection] = Field(min_length=7)
    routes: dict[RouteId, RouteCopy]
    unknown_topic: UnknownTopic
    policies: list[Policy]
    policy_warning: str

    def answer_template(self, domain: "DomainPack", topic_id: str) -> list[AnswerSection]:
        """Sections a final answer must contain, in contract order.

        The core contract always comes first; the topic adds the extra fields
        it names. An unknown topic gets the core only.
        """

        topic = domain.topic(topic_id)
        extra = {field.id: field for field in domain.answer_template.extra_fields}
        return [
            *self.answer_contract,
            *(
                AnswerSection(id=field_id, label=extra[field_id].label, help=extra[field_id].help)
                for field_id in (topic.extra_answer_fields if topic else [])
            ),
        ]


# --- domain pack ----------------------------------------------------------------


class RequiredFact(ConfigModel):
    id: str
    question: str
    detect_keywords: Keywords


class SourceRef(ConfigModel):
    title: str = Field(max_length=300)
    type: str = Field(max_length=60)
    citation: str = Field(max_length=500)


class Topic(ConfigModel):
    id: Id
    label: ShortLabel
    situation: str
    description: str
    keywords: Keywords
    audiences: list[str]
    required_facts: list[RequiredFact]
    extra_answer_fields: list[str]
    orientation: str
    source: SourceRef


class Option(ConfigModel):
    value: str
    label: str


class IntakeQuestion(ConfigModel):
    id: str
    label: str
    type: Literal["choice", "yesno", "date", "text"]
    required: bool
    help: str | None = None
    options: list[Option] | None = None

    def accepts(self, value: str) -> bool:
        """Whether ``value`` is a valid stored answer to this question."""

        if self.type == "choice":
            return value in {option.value for option in self.options or []}
        if self.type == "yesno":
            return value in YES_NO_LABELS
        if self.type == "date":
            return parse_intake_date(value) is not None
        return bool(value.strip())


class RouteRule(ConfigModel):
    """Applies when one of ``keywords`` occurs and, if given, one of ``also_keywords``.

    Never applies when one of ``except_keywords`` occurs.
    """

    id: str
    keywords: Keywords
    also_keywords: Keywords = []
    except_keywords: Keywords = []


class OutOfScopeRule(RouteRule):
    # Part of the status history line, which holds 300 characters.
    reason: str = Field(max_length=230)
    referral: str = Field(max_length=500)


class SelfHelp(ConfigModel):
    label: str
    url: str


class FreeRouteRule(RouteRule):
    reason: str
    self_help: SelfHelp


class TagRule(ConfigModel):
    label: str
    keywords: Keywords


class ComplexityThresholds(ConfigModel):
    medium_chars: int
    high_chars: int
    high_signals: int


class Triage(ConfigModel):
    out_of_scope: list[OutOfScopeRule]
    free_route: list[FreeRouteRule]
    tags: list[TagRule] = []
    complexity_signals: Keywords
    complexity_thresholds: ComplexityThresholds
    urgency_keywords: Keywords
    information_need_terms: Keywords


class PriceBand(ConfigModel):
    label: str
    fee_cents: int = Field(gt=0)
    minutes_min: int
    minutes_max: int


class InformationFee(ConfigModel):
    min_cents: int = Field(gt=0)
    max_cents: int = Field(gt=0)
    per_quarter_hour_cents: int = Field(gt=0)


class Pricing(Todo):
    currency: str
    vat_included: bool
    bands: dict[PriceBandId, PriceBand]
    information_fee: InformationFee


class Deadlines(ConfigModel):
    default_label: ShortLabel
    urgent_label: ShortLabel


class Orientation(ConfigModel):
    default_text: str
    default_question: str
    disclaimer: str


class ExtraAnswerField(ConfigModel):
    id: str
    label: str
    help: str


class AnswerTemplate(ConfigModel):
    extra_fields: list[ExtraAnswerField]


class AdmissionRequirement(ConfigModel):
    id: str
    label: str
    evidence: str
    mandatory: bool


class ExpertAdmission(ConfigModel):
    summary: str
    reverification_months: int
    requirements: list[AdmissionRequirement]


class RegulatoryFlag(ConfigModel):
    id: str
    label: str
    rule: str


class Vocabulary(ConfigModel):
    question: str
    expert: ShortLabel
    expert_plural: str
    domain_label: str


class Audience(ConfigModel):
    id: Id
    label: ShortLabel
    description: str


class DemoExample(ConfigModel):
    example_topic: str
    example_situation: str
    example_question: str
    example_answers: dict[str, str] = {}
    preview_explanation: str


class DomainPack(Todo):
    schema_version: int
    id: Id
    version: Version
    status: ConfigStatus
    name: ShortLabel
    case_prefix: str = Field(min_length=1, max_length=6)
    vocabulary: Vocabulary
    audiences: list[Audience]
    topics: list[Topic] = Field(min_length=1)
    intake_questions: list[IntakeQuestion]
    triage: Triage
    pricing: Pricing
    deadlines: Deadlines
    orientation: Orientation
    answer_template: AnswerTemplate
    expert_admission: ExpertAdmission
    regulatory: list[RegulatoryFlag]
    demo: DemoExample

    def topic(self, topic_id: str) -> Topic | None:
        return next((topic for topic in self.topics if topic.id == topic_id), None)


# --- demo content -----------------------------------------------------------------


class DemoExpert(ConfigModel):
    name: str = Field(max_length=160)
    initials: str = Field(max_length=3)
    specialisms: list[str] = Field(min_length=1)
    preference: str


class DemoExamples(ConfigModel):
    external_ai: str
    information_question: str
    information_answer: str
    claim_message: str
    review_sections: dict[str, str]
    review_notes: str


class DemoSource(ConfigModel):
    title: str
    type: str


class DemoHistory(ConfigModel):
    label: str
    date: str


class DemoCase(ConfigModel):
    code: str
    topic: str
    title: str
    tags: list[str]
    summary: str
    facts: list[str] = Field(min_length=1)
    answers: dict[str, str]
    band: PriceBandId
    missing: int = Field(ge=0)
    match: int = Field(ge=0, le=100)
    status: Literal[
        "PENDING_REVIEW",
        "PUBLISHED",
        "CLAIMED",
        "AWAITING_PAYMENT",
        "PAID",
        "IN_REVIEW",
        "DELIVERED",
        "REFERRED",
    ]
    question: str
    ai_answer: str
    external_ai: str | None = None
    source: DemoSource
    answer_sections: dict[str, str] | None = None
    history: list[DemoHistory] = Field(min_length=1)


class DemoPack(Todo):
    """Fictional workspace content for one domain; never used for real cases."""

    schema_version: int
    id: str
    expert: DemoExpert
    examples: DemoExamples
    cases: list[DemoCase] = Field(min_length=1)


# --- brand ---------------------------------------------------------------------


class Colors(ConfigModel):
    ink: HexColor
    muted: HexColor
    line: HexColor
    paper: HexColor
    card: HexColor
    accent: HexColor
    positive: HexColor
    soft: HexColor


class Theme(ConfigModel):
    colors: Colors
    font_heading: str
    font_body: str


class Legal(ConfigModel):
    entity_name: str
    kvk: str
    intermediary_statement: str
    terms_url: str
    privacy_url: str


class PlatformFee(Todo):
    percentage: float = Field(ge=0, le=100)


class PartnerLink(ConfigModel):
    label: str
    href: str


class Links(ConfigModel):
    workspace: bool
    investors: bool
    partners: list[PartnerLink]


class Seo(ConfigModel):
    title: str
    description: str


class BrandConfig(Todo):
    schema_version: int
    id: Id
    status: ConfigStatus
    primary_domain: str
    domains: list[str] = Field(min_length=1)
    name: str
    logo_mark: str
    tagline: str
    url: str
    locale: str
    theme: Theme
    seo: Seo
    # Copy is presentation only and read by the frontend; the backend only
    # checks that it is an object so a broken file still fails at startup.
    copy_: dict = Field(alias="copy")
    legal: Legal
    platform_fee: PlatformFee
    links: Links
    demo_notice: str
