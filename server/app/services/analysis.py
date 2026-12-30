"""Deterministic, domain-pack-driven case structuring and triage.

This module contains no domain knowledge. Topics, keywords, required facts,
complexity signals, price bands, deadlines, orientation texts, sources and
route rules all come from the domain pack in ``config/domains/<id>.json``.
Switching the active brand therefore switches the whole rule set.

A future AI provider must return the same ``AnalysisResult`` contract through
``ai_provider.py``; the route and price stay platform rules, not AI output.
"""

import re
from dataclasses import dataclass, field

from ..platform_config import DomainPack, Topic
from ..platform_config.models import RouteRule

UNKNOWN_TOPIC_ID = "unknown"
LEGACY_UNKNOWN_VALUES = {"", "unknown", "weet ik niet", "ik weet het niet"}
COMPLEXITY_LABELS = {"LOW": "Laag", "MEDIUM": "Gemiddeld", "HIGH": "Hoog"}
URGENT_VALUES = {"spoed", "hoog", "urgent"}


@dataclass(frozen=True)
class AnalysisResult:
    title: str
    category: str
    tags: list[str]
    summary: str
    facts: list[str]
    concrete_question: str
    complexity: str
    minutes_min: int
    minutes_max: int
    fee_cents: int
    deadline_label: str
    missing_information: list[str]
    draft_answer: str
    source_title: str
    source_type: str
    source_citation: str
    source_version: str
    # Domain-pack provenance and triage outcome.
    domain_pack_id: str = ""
    domain_pack_version: str = ""
    topic_id: str = UNKNOWN_TOPIC_ID
    price_band: str = "LOW"
    route: str = "EXPERT"
    route_reason: str = ""
    referral: str | None = None
    self_help: dict[str, str] | None = field(default=None)


def _sentences(text: str) -> list[str]:
    compact = re.sub(r"\s+", " ", text).strip()
    return [part.strip(" -•") for part in re.split(r"(?<=[.!?])\s+|\n+", compact) if part.strip()]


def _contains(lowered: str, keywords: list[str]) -> list[str]:
    return [keyword for keyword in keywords if keyword.lower() in lowered]


def resolve_topic(domain: DomainPack, text: str, supplied: str) -> Topic | None:
    """Pick the topic the customer chose, else the best keyword match.

    ``supplied`` may be a topic id (new intake) or a topic label (older
    clients). "Ik weet het niet" is always valid and falls through to keyword
    matching; when nothing matches the case stays on the unknown topic.
    """

    wanted = (supplied or "").strip().lower()
    if wanted not in LEGACY_UNKNOWN_VALUES:
        for topic in domain.topics:
            if wanted in {topic.id.lower(), topic.label.lower()}:
                return topic
    lowered = text.lower()
    scores = [(len(_contains(lowered, topic.keywords)), index, topic) for index, topic in enumerate(domain.topics)]
    best = max(scores, key=lambda item: (item[0], -item[1]))
    return best[2] if best[0] > 0 else None


def derive_title(text: str) -> str:
    """Short title from the question or the first fact."""

    compact = " ".join(text.split())
    return compact[:87].rstrip() + ("..." if len(compact) > 87 else "")


def _price_band(domain: DomainPack, text: str) -> str:
    triage = domain.triage
    thresholds = triage.complexity_thresholds
    signals = len(_contains(text.lower(), triage.complexity_signals))
    if len(text) > thresholds.high_chars or signals >= thresholds.high_signals:
        return "HIGH"
    if len(text) > thresholds.medium_chars or signals >= 1:
        return "MEDIUM"
    return "LOW"


def _applies(rule: RouteRule, lowered: str) -> bool:
    """One of ``keywords``, one of ``alsoKeywords`` if given, and none of ``exceptKeywords``."""

    return (
        bool(_contains(lowered, rule.keywords))
        and (not rule.also_keywords or bool(_contains(lowered, rule.also_keywords)))
        and not _contains(lowered, rule.except_keywords)
    )


def _route(domain: DomainPack, text: str, band: str) -> tuple[str, str, str | None, dict[str, str] | None]:
    """Mirrored for the static demo in frontend/app/lib/triage.ts; tests/data/triage_cases.json runs on both."""

    lowered = text.lower()
    # Out of scope always wins over the free route.
    for rule in domain.triage.out_of_scope:
        if _applies(rule, lowered):
            return "OUT_OF_SCOPE", rule.reason, rule.referral, None
    if band == "LOW":
        for rule in domain.triage.free_route:
            if _applies(rule, lowered):
                return "FREE", rule.reason, None, rule.self_help.model_dump()
    return "EXPERT", "", None, None


def analyse(
    *,
    domain: DomainPack,
    anonymized_text: str,
    supplied_title: str,
    supplied_question: str,
    supplied_category: str,
    urgency: str,
) -> AnalysisResult:
    sentences = _sentences(anonymized_text)
    lowered = anonymized_text.lower()
    topic = resolve_topic(domain, anonymized_text, supplied_category)
    category = topic.label if topic else domain.name

    tags = [rule.label for rule in domain.triage.tags if _contains(lowered, rule.keywords)]
    if not tags:
        tags = [category.lower(), "inhoudelijke controle nodig"]

    facts = sentences[:5] or ["De klant heeft nog onvoldoende feitelijke informatie gegeven."]
    joined = " ".join(facts)
    summary = joined[:497].rstrip() + ("..." if len(joined) > 497 else "")
    title = supplied_title.strip() or derive_title(facts[0])
    question = supplied_question.strip() or domain.orientation.default_question

    band_id = _price_band(domain, anonymized_text)
    band = domain.pricing.bands[band_id]
    # The question alone can decide the route: "Wat moet ik met deze dagvaarding?"
    route, route_reason, referral, self_help = _route(domain, f"{anonymized_text}\n{question}", band_id)
    if route == "EXPERT":
        route_reason = f"{topic.label}: een" if topic else "Een"
        route_reason += f" {domain.vocabulary.expert} moet de feiten en termijnen controleren."

    missing = []
    if topic is not None:
        missing = [
            fact.question
            for fact in topic.required_facts
            if not _contains(lowered, fact.detect_keywords)
        ]
    else:
        missing.append("Beschrijf kort waar uw vraag over gaat, zodat het juiste onderwerp kan worden gekozen.")
    if not missing:
        missing.append(f"Een {domain.vocabulary.expert} moet de genoemde feiten en bewijsstukken nog verifiëren.")

    urgent = urgency.strip().lower() in URGENT_VALUES or bool(_contains(lowered, domain.triage.urgency_keywords))
    deadline = domain.deadlines.urgent_label if urgent else domain.deadlines.default_label

    if topic is not None:
        draft = topic.orientation
        source_title, source_type, citation = topic.source.title, topic.source.type, topic.source.citation
    else:
        draft = domain.orientation.default_text
        source_title = f"{domain.name}: bron nog door {domain.vocabulary.expert} vast te stellen"
        source_type, citation = "PENDING", "Nog geen onderwerp vastgesteld"

    return AnalysisResult(
        title=title,
        category=category,
        tags=tags[:5],
        summary=summary,
        facts=facts,
        concrete_question=question,
        complexity=COMPLEXITY_LABELS[band_id],
        minutes_min=band.minutes_min,
        minutes_max=band.minutes_max,
        fee_cents=band.fee_cents,
        deadline_label=deadline,
        missing_information=missing,
        draft_answer=draft,
        source_title=source_title,
        source_type=source_type,
        source_citation=citation,
        source_version=f"Domeinpakket {domain.version} — niet live juridisch gecontroleerd",
        domain_pack_id=domain.id,
        domain_pack_version=domain.version,
        topic_id=topic.id if topic else UNKNOWN_TOPIC_ID,
        price_band=band_id,
        route=route,
        route_reason=route_reason,
        referral=referral,
        self_help=self_help,
    )


def evaluate_information_need(
    *, domain: DomainPack, question: str, estimated_extra_minutes: int
) -> tuple[bool, int, int, str]:
    """Lean, explainable gate for extra information; replaceable later.

    An AI may suggest a classification in a future adapter, but it may not
    change the fee. Terms and fee caps come from the domain pack.
    """

    matched = _contains(question.lower(), domain.triage.information_need_terms)
    if not matched:
        return False, 82, 0, (
            "Deze vraag lijkt nuttig voor context, maar is volgens de regels van dit "
            "domein niet noodzakelijk om de vraag te beoordelen."
        )
    fee = domain.pricing.information_fee
    quarters = (estimated_extra_minutes + 14) // 15
    proposed = min(fee.max_cents, max(fee.min_cents, quarters * fee.per_quarter_hour_cents))
    return (
        True,
        min(95, 70 + len(matched) * 8),
        proposed,
        "De gevraagde informatie raakt een noodzakelijk feit: " + ", ".join(matched) + ".",
    )
