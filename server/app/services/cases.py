import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import models
from ..config import get_settings
from ..platform_config import DomainPack, active_brand, get_domain, get_registry
from ..platform_config.models import AUDIENCE_QUESTION_ID, UNKNOWN_ANSWER
from ..schemas import (
    AttachmentRead,
    CaseCreate,
    CaseListItem,
    CaseRead,
    ClaimRead,
    ExpertReviewRead,
    InformationRequestRead,
    PaymentRead,
    StructureConfirmation,
)
from .ai_provider import get_case_analysis_provider
from .analysis import UNKNOWN_TOPIC_ID, AnalysisResult, derive_title, resolve_topic
from .anonymisation import anonymise, is_readable, visible_text
from .answer_contract import answer_template, current_template
from .intake_summary import (
    anonymise_intake_answers,
    intake_summary,
    labelled_answers,
    validate_intake_answers,
)


CASE_LOAD_OPTIONS = (
    selectinload(models.Case.raw_inputs),
    selectinload(models.Case.attachments),
    selectinload(models.Case.external_ai_answers),
    selectinload(models.Case.facts),
    selectinload(models.Case.issues),
    selectinload(models.Case.summary),
    selectinload(models.Case.anonymized),
    selectinload(models.Case.ai_executions),
    selectinload(models.Case.ai_answers)
    .selectinload(models.AIAnswer.claims)
    .selectinload(models.AIClaim.source_links)
    .selectinload(models.AIClaimSource.source),
    selectinload(models.Case.provenance),
    selectinload(models.Case.history),
    selectinload(models.Case.claims).selectinload(models.ExpertClaim.expert),
    selectinload(models.Case.payments),
    selectinload(models.Case.information_requests).selectinload(models.InformationRequest.expert),
    selectinload(models.Case.reviews).selectinload(models.ExpertReview.expert),
    selectinload(models.Case.reviews).selectinload(models.ExpertReview.items),
)


# The specialist reads documents only once the base fee is paid.
PAID_STATUSES = frozenset(
    {
        "PAID",
        "IN_REVIEW",
        "NEEDS_INFORMATION",
        "AWAITING_INFORMATION_PAYMENT",
        "ANSWER_SUBMITTED",
        "DELIVERED",
    }
)


def content_hash(value: str | dict | list) -> str:
    serialized = value if isinstance(value, str) else json.dumps(value, sort_keys=True)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def get_case_or_404(session: Session, case_id: str) -> models.Case:
    statement = select(models.Case).where(
        (models.Case.id == case_id) | (models.Case.public_code == case_id)
    )
    case = session.scalar(statement.options(*CASE_LOAD_OPTIONS))
    if case is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Casus niet gevonden")
    return case


def _add_provenance(
    session: Session,
    *,
    case: models.Case,
    entity_type: str,
    entity_id: str,
    origin_type: str,
    creation_method: str,
    schema_version: str,
    value: str | dict | list,
    producer_user_id: str | None = None,
    ai_execution_id: str | None = None,
) -> None:
    session.add(
        models.ProvenanceRecord(
            case_id=case.id,
            entity_type=entity_type,
            entity_id=entity_id,
            origin_type=origin_type,
            producer_user_id=producer_user_id,
            ai_execution_id=ai_execution_id,
            creation_method=creation_method,
            schema_version=schema_version,
            content_hash=content_hash(value),
        )
    )


def _validate_audience(domain: DomainPack, audience: str) -> None:
    if audience and audience != UNKNOWN_ANSWER and audience not in {item.id for item in domain.audiences}:
        raise HTTPException(status_code=422, detail="Onbekende doelgroep voor dit domein")


def _fit(column: str, value: str) -> str:
    """Placeholders can make a short text longer than its column."""

    return value[: models.Case.__table__.c[column].type.length]


def _tax_year(payload: CaseCreate, intake_answers: dict[str, str]) -> str:
    """Explicit field first; else the pack's own ``tax_year`` question, if it has one."""

    answer = intake_answers.get("tax_year", UNKNOWN_ANSWER)
    if payload.tax_year == CaseCreate.model_fields["tax_year"].default and answer != UNKNOWN_ANSWER:
        return _fit("tax_year", answer)
    return _fit("tax_year", anonymise(payload.tax_year).text)


def _derived_columns(analysis: AnalysisResult) -> dict[str, Any]:
    """Columns of a case that depend on its text; rebuilt whenever that text changes."""

    return {
        "title": _fit("title", analysis.title),
        "category": analysis.category,
        "specialization_tags": analysis.tags,
        "deadline_label": analysis.deadline_label,
        "topic_id": analysis.topic_id,
        "route": analysis.route,
        "route_reason": analysis.route_reason,
        "referral": analysis.referral,
        "self_help": analysis.self_help,
    }


def _referral_history(route_reason: str) -> str:
    return "Vraag valt buiten de afgebakende beoordeling en is doorverwezen: " + route_reason


def _store_structure(session: Session, case: models.Case, analysis: AnalysisResult, *, source_text: str) -> None:
    """Store summary, facts, open points and draft answer, replacing earlier ones.

    Used at submission and again at confirmation, so nothing derived from a
    text the customer changed can stay behind.
    """

    provider = get_case_analysis_provider()
    output_payload = {
        "title": analysis.title,
        "category": analysis.category,
        "tags": analysis.tags,
        "summary": analysis.summary,
        "facts": analysis.facts,
        "question": analysis.concrete_question,
        "complexity": analysis.complexity,
        "domain_pack": f"{analysis.domain_pack_id}@{analysis.domain_pack_version}",
        "topic_id": analysis.topic_id,
        "route": analysis.route,
    }
    execution = models.AIExecution(
        task_type="STRUCTURE_AND_DRAFT",
        provider=provider.name,
        model=provider.model,
        input_snapshot_hash=content_hash(source_text),
        output_hash=content_hash(output_payload),
    )
    case.ai_executions.append(execution)
    session.flush()

    if case.summary is None:
        case.summary = models.CaseSummary()
    case.summary.short_title = case.title
    case.summary.summary = analysis.summary
    case.summary.concrete_question = analysis.concrete_question
    case.facts = [
        models.StructuredFact(position=position, label=f"Feit {position}", value=fact)
        for position, fact in enumerate(analysis.facts, start=1)
    ]
    case.issues = [
        models.CaseIssue(issue_type="MISSING_FACT", severity="MEDIUM", description=description)
        for description in analysis.missing_information
    ]
    for old in case.ai_answers:
        for link in (link for claim in old.claims for link in claim.source_links):
            session.delete(link.source)
    source = models.Source(
        title=analysis.source_title,
        source_type=analysis.source_type,
        citation=analysis.source_citation,
        version_or_date=analysis.source_version,
        official=False,
        demo_only=True,
    )
    claim = models.AIClaim(
        position=1,
        claim_key="orientation-only",
        claim_text=analysis.draft_answer,
        certainty="LOW",
        requires_missing_fact=True,
        source_links=[models.AIClaimSource(source=source)],
    )
    answer = models.AIAnswer(ai_execution_id=execution.id, answer_text=analysis.draft_answer, claims=[claim])
    case.ai_answers = [answer]
    session.flush()

    produced = [
        ("CaseSummary", case.summary.id, "DERIVED", case.summary.schema_version, output_payload),
        *(("StructuredFact", fact.id, "EXTRACTED", "structured-fact.v1", fact.value) for fact in case.facts),
        ("AIAnswer", answer.id, "CREATED", answer.answer_schema_version, answer.answer_text),
    ]
    for entity_type, entity_id, method, schema_version, value in produced:
        _add_provenance(
            session,
            case=case,
            entity_type=entity_type,
            entity_id=entity_id,
            origin_type="PLATFORM_AI",
            creation_method=method,
            schema_version=schema_version,
            value=value,
            ai_execution_id=execution.id,
        )
    _add_provenance(
        session,
        case=case,
        entity_type="Source",
        entity_id=source.id,
        origin_type="IMPORTED_SOURCE",
        creation_method="IMPORTED",
        schema_version="source.v1",
        value={"title": source.title, "citation": source.citation, "version": source.version_or_date},
    )


def create_case(session: Session, payload: CaseCreate, *, customer: models.User) -> models.Case:
    if not is_readable(payload.description):
        raise HTTPException(status_code=422, detail="De omschrijving bevat geen leesbare tekst")
    anonymized_result = anonymise(payload.description)
    anonymized_title = anonymise(payload.title).text
    anonymized_question = anonymise(payload.question).text
    brand = active_brand()
    domain = get_domain(brand.primary_domain)
    original_answers = validate_intake_answers(domain, payload.intake_answers)
    intake_answers = anonymise_intake_answers(domain, original_answers)
    # The audience is not repeated in ``intake_summary``, so it must end up in
    # ``client_type`` whichever of the two fields the client used.
    audience_id = payload.audience or intake_answers.get(AUDIENCE_QUESTION_ID, "")
    _validate_audience(domain, audience_id)
    analysis = get_case_analysis_provider().analyse(
        domain=domain,
        anonymized_text=anonymized_result.text,
        supplied_title=anonymized_title,
        supplied_question=anonymized_question,
        supplied_category=payload.category,
        urgency=payload.urgency,
    )
    initial_status = "REFERRED" if analysis.route == "OUT_OF_SCOPE" else "PENDING_REVIEW"
    client_type = payload.client_type
    if audience_id:
        client_type = next(
            (audience.label for audience in domain.audiences if audience.id == audience_id),
            client_type,
        )
    case = models.Case(
        public_code=f"{domain.case_prefix}-{uuid4().hex[:6].upper()}",
        customer_id=customer.id,
        **_derived_columns(analysis),
        topic_chosen=resolve_topic(domain, "", payload.category) is not None,
        # Free-text fields are shown to advisors on the jobboard, so they pass
        # through the same anonymisation as the description.
        client_type=_fit("client_type", anonymise(client_type).text),
        tax_year=_tax_year(payload, intake_answers),
        urgency=_fit("urgency", anonymise(payload.urgency).text),
        complexity=analysis.complexity,
        estimated_minutes_min=analysis.minutes_min,
        estimated_minutes_max=analysis.minutes_max,
        offered_fee_cents=analysis.fee_cents,
        status=initial_status,
        brand_id=brand.id,
        domain_pack_id=domain.id,
        domain_pack_version=domain.version,
        intake_answers=intake_answers or None,
        answer_template=[
            section.model_dump() for section in current_template(domain, analysis.topic_id)
        ],
        intake_snapshot=labelled_answers(domain, intake_answers),
    )
    session.add(case)
    session.flush()

    raw_input = models.RawCaseInput(
        case_id=case.id,
        raw_text=payload.description,
        concrete_question=payload.question,
        intake_answers=original_answers or None,
        submitted_by=customer.id,
    )
    session.add(raw_input)
    session.flush()

    if payload.external_ai_answer:
        anonymized_external_answer = anonymise(payload.external_ai_answer).text
        external = models.ExternalAIAnswer(
            case_id=case.id,
            answer_text=payload.external_ai_answer,
            anonymized_answer_text=anonymized_external_answer,
        )
        session.add(external)
        session.flush()
        _add_provenance(
            session,
            case=case,
            entity_type="ExternalAIAnswer",
            entity_id=external.id,
            origin_type="EXTERNAL_AI",
            creation_method="IMPORTED",
            schema_version="external-ai-answer.v1",
            value=external.answer_text,
            producer_user_id=customer.id,
        )

    anonymized = models.AnonymizedCase(
        case_id=case.id,
        anonymized_text=anonymized_result.text,
        detected_entity_counts=anonymized_result.entity_counts,
    )
    session.add(anonymized)
    session.flush()
    _store_structure(session, case, analysis, source_text=payload.description)

    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=None,
            to_status=initial_status,
            actor_type="CUSTOMER",
            actor_id=customer.id,
            reason=(
                _referral_history(analysis.route_reason)
                if initial_status == "REFERRED"
                else "Casus ingediend, lokaal gestructureerd en geanonimiseerd."
            ),
        )
    )
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=customer.id,
            action="CASE_CREATED",
            object_type="Case",
            object_id=case.id,
            metadata_json={
                "public_code": case.public_code,
                "status": case.status,
                "brand_id": brand.id,
                "domain_pack": f"{domain.id}@{domain.version}",
                "route": analysis.route,
                "detected_entity_counts": anonymized_result.entity_counts,
            },
        )
    )

    session.flush()
    _add_provenance(
        session,
        case=case,
        entity_type="RawCaseInput",
        entity_id=raw_input.id,
        origin_type="CUSTOMER",
        creation_method="CREATED",
        schema_version="raw-case-input.v1",
        value=payload.description,
        producer_user_id=customer.id,
    )
    _add_provenance(
        session,
        case=case,
        entity_type="AnonymizedCase",
        entity_id=anonymized.id,
        origin_type="SYSTEM_RULE",
        creation_method="DERIVED",
        schema_version="anonymized-case.v1",
        value=anonymized.anonymized_text,
    )

    session.commit()
    return get_case_or_404(session, case.id)


def confirm_structure(
    session: Session, case: models.Case, confirmation: StructureConfirmation
) -> models.Case:
    if not confirmation.anonymisation_confirmed:
        raise HTTPException(
            status_code=422,
            detail="De klant moet eerst de geanonimiseerde tekst controleren en bevestigen",
        )
    if case.status != "PENDING_REVIEW":
        raise HTTPException(status_code=409, detail="Alleen een casus in controle kan worden bevestigd")
    if case.summary is None:
        raise HTTPException(status_code=409, detail="Casussamenvatting ontbreekt")
    if case.anonymized is None:
        raise HTTPException(status_code=409, detail="Geanonimiseerde casus ontbreekt")
    edited = _apply_confirmed_texts(session, case, confirmation)
    case.summary.confirmed_at = datetime.now(timezone.utc)
    for fact in case.facts:
        fact.customer_confirmation = "CONFIRMED"
    if case.route == "OUT_OF_SCOPE":
        # What the customer added shows that this question must be referred.
        case.status = "REFERRED"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status="PENDING_REVIEW",
            to_status=case.status,
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            reason=(
                _referral_history(case.route_reason)
                if case.status == "REFERRED"
                else "Klant heeft de gestructureerde feiten en anonimisering bevestigd."
            ),
        )
    )
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            action="CASE_STRUCTURE_CONFIRMED",
            object_type="Case",
            object_id=case.id,
            metadata_json={
                "version": case.version,
                "anonymisation_confirmed": True,
                "route": case.route,
                "edited_fields": edited,
            },
        )
    )
    session.commit()
    return get_case_or_404(session, case.id)


def _refuse_sensitive_texts(texts: list[tuple[str, str | None]]) -> None:
    """Name every supplied field in which the automatic check still finds personal data."""

    problems = [
        f"{field} bevat nog herkenbare gegevens: {', '.join(found)}"
        for field, text in texts
        if text and (found := anonymise(text).entity_counts)
    ]
    if problems:
        raise HTTPException(status_code=422, detail=". ".join(problems))


def _apply_confirmed_texts(
    session: Session, case: models.Case, confirmation: StructureConfirmation
) -> list[str]:
    """Store what the customer confirmed and rebuild everything derived from it.

    A specialist may read these texts only. Everything derived from them is
    rebuilt, labels and open points included: a tag can also tell what the
    customer removed. Only a topic the customer chose and the price that was
    shown stay as they were. What was not supplied keeps its anonymised value.
    The original input records are never changed. Returns the names of the
    edited fields.
    """

    # Use the pack the case was created with, not today's active one.
    domain = get_domain(case.domain_pack_id)
    external = case.external_ai_answers[-1] if case.external_ai_answers else None
    intake = intake_summary(case)
    free_text = {item["id"]: item["label"] for item in intake if item["free_text"]}
    supplied_answers = confirmation.intake_answers or {}
    if unknown := sorted(set(supplied_answers) - set(free_text)):
        raise HTTPException(
            status_code=422, detail=f"Alleen open antwoorden kunnen worden aangepast, niet: {', '.join(unknown)}"
        )
    if confirmation.external_ai_answer and external is None:
        raise HTTPException(status_code=422, detail="Bij deze vraag is geen AI-antwoord aangeleverd")
    _refuse_sensitive_texts(
        [
            ("De geanonimiseerde tekst", confirmation.anonymized_text),
            ("De vraag", confirmation.question),
            ("Het AI-antwoord", confirmation.external_ai_answer),
            *((f"Het antwoord op '{free_text[key]}'", value) for key, value in supplied_answers.items()),
        ]
    )

    for field, supplied in (
        ("De geanonimiseerde tekst", confirmation.anonymized_text),
        ("De vraag", confirmation.question),
    ):
        if supplied and not is_readable(supplied):
            raise HTTPException(status_code=422, detail=f"{field} bevat geen leesbare tekst")

    edited: list[str] = []

    def confirmed(field: str, current: str, supplied: str | None, entity_type: str, entity_id: str) -> str:
        if supplied is None:
            return anonymise(current).text
        supplied = visible_text(supplied).strip()
        if supplied != current:
            edited.append(field)
            _add_provenance(
                session,
                case=case,
                entity_type=entity_type,
                entity_id=entity_id,
                origin_type="CUSTOMER",
                creation_method="EDITED",
                schema_version="customer-confirmation.v1",
                value=supplied,
                producer_user_id=case.customer_id,
            )
        return supplied

    text = confirmed(
        "anonymized_text",
        case.anonymized.anonymized_text,
        confirmation.anonymized_text or None,
        "AnonymizedCase",
        case.anonymized.id,
    )
    question = confirmed(
        "question", case.summary.concrete_question, confirmation.question, "CaseSummary", case.summary.id
    )
    if external is not None and external.anonymized_answer_text is not None:
        external.anonymized_answer_text = confirmed(
            "external_ai_answer",
            external.anonymized_answer_text,
            confirmation.external_ai_answer,
            "ExternalAIAnswer",
            external.id,
        )
    answers = {
        item["id"]: confirmed(
            f"intake_answers.{item['id']}",
            item["value"],
            supplied_answers.get(item["id"]),
            "IntakeAnswer",
            case.id,
        )
        for item in intake
        if item["free_text"]
    }
    case.intake_snapshot = [
        item | {"value": answers.get(item["id"], item["value"])}
        for item in intake
        if answers.get(item["id"], item["value"])
    ]
    case.intake_answers = {**(case.intake_answers or {}), **answers} or None

    own_question = question if question != domain.orientation.default_question else ""
    analysis = get_case_analysis_provider().analyse(
        domain=domain,
        anonymized_text=text,
        supplied_title=derive_title(own_question),
        supplied_question=question,
        supplied_category=case.topic_id if case.topic_chosen else UNKNOWN_TOPIC_ID,
        urgency=case.urgency,
    )
    case.anonymized.anonymized_text = text
    if analysis.topic_id != case.topic_id:
        # Another topic can ask for other sections in the final answer.
        case.answer_template = [
            section.model_dump() for section in current_template(domain, analysis.topic_id)
        ]
    for column, value in _derived_columns(analysis).items():
        setattr(case, column, value)
    _store_structure(session, case, analysis, source_text=text)
    session.expire(case, ["provenance"])
    return edited


def publish_case(
    session: Session, case: models.Case, *, admin: models.User | None = None
) -> models.Case:
    if case.route == "OUT_OF_SCOPE" or case.status == "REFERRED":
        raise HTTPException(
            status_code=409,
            detail="Deze vraag valt buiten de afgebakende beoordeling en is doorverwezen",
        )
    if case.status != "PENDING_REVIEW":
        raise HTTPException(status_code=409, detail="Casus kan vanuit deze status niet worden gepubliceerd")
    if case.summary is None or case.summary.confirmed_at is None:
        raise HTTPException(status_code=409, detail="De klant moet eerst de casusstructuur bevestigen")
    if case.anonymized is None:
        raise HTTPException(status_code=409, detail="Geanonimiseerde casus ontbreekt")
    previous = case.status
    case.status = "PUBLISHED"
    case.published_at = datetime.now(timezone.utc)
    case.version += 1
    case.anonymized.review_status = "APPROVED"
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=previous,
            to_status=case.status,
            actor_type="ADMIN",
            actor_id=admin.id if admin else None,
            reason="Anonimisering en structuur gecontroleerd; casus gepubliceerd.",
        )
    )
    session.add(
        models.AuditLog(
            actor_type="ADMIN",
            actor_id=admin.id if admin else None,
            action="CASE_PUBLISHED",
            object_type="Case",
            object_id=case.id,
            metadata_json={"from_status": previous, "to_status": case.status},
        )
    )
    session.commit()
    return get_case_or_404(session, case.id)


def _specialisation_label(case: models.Case) -> str:
    """Uses the topic label stored with the case, so a pack change cannot break it."""

    domain = get_registry().domains.get(case.domain_pack_id)
    if domain is None:
        return case.category
    expert = domain.vocabulary.expert
    known_topic = case.topic_id != get_registry().platform.unknown_topic.id
    return f"{expert[:1].upper()}{expert[1:]}" + (f" · {case.category}" if known_topic else "")


def claim_to_read(claim: models.ExpertClaim) -> ClaimRead:
    # Rating and score are invented and may never appear for a real specialist.
    demo = get_settings().is_demo_env
    return ClaimRead(
        id=claim.id,
        expert_id=claim.expert_id,
        expert_name=claim.expert.display_name,
        expert_specialisation=_specialisation_label(claim.case),
        expert_rating=4.8 if demo else None,
        status=claim.status,
        match_score=claim.match_score if demo else None,
        message=claim.message,
        created_at=claim.created_at,
        selected_at=claim.selected_at,
    )


def review_to_read(review: models.ExpertReview) -> ExpertReviewRead:
    return ExpertReviewRead(
        id=review.id,
        expert_id=review.expert_id,
        expert_name=review.expert.display_name,
        final_answer=review.final_answer,
        answer_sections=review.answer_sections or [],
        notes=review.notes,
        status=review.status,
        created_at=review.created_at,
        submitted_at=review.submitted_at,
        items=review.items,
    )


def information_request_to_read(
    request: models.InformationRequest, *, include_original: bool = True
) -> InformationRequestRead:
    customer_answer = request.customer_answer
    if customer_answer and not include_original:
        customer_answer = anonymise(customer_answer).text
    return InformationRequestRead(
        id=request.id,
        expert_id=request.expert_id,
        expert_name=request.expert.display_name,
        status=request.status,
        question=request.question,
        rationale=request.rationale,
        required_for_assessment=request.required_for_assessment,
        evaluation_origin=request.evaluation_origin,
        evaluation_confidence=request.evaluation_confidence,
        proposed_fee_delta_cents=request.proposed_fee_delta_cents,
        approved_fee_delta_cents=request.approved_fee_delta_cents,
        platform_decision_note=request.platform_decision_note,
        platform_decided_at=request.platform_decided_at,
        customer_answer=customer_answer,
        created_at=request.created_at,
        evaluated_at=request.evaluated_at,
        answered_at=request.answered_at,
        accepted_at=request.accepted_at,
    )


def expert_attachments(case: models.Case, expert_id: str) -> list[tuple[models.CaseAttachment, str]]:
    """Documents this specialist may read, each with a neutral file name.

    Only for the selected specialist, only after payment, and only documents
    that the customer agreed to share and that passed the malware scan.
    """

    selected = any(claim.expert_id == expert_id and claim.status == "SELECTED" for claim in case.claims)
    if not selected or case.status not in PAID_STATUSES:
        return []
    return [
        (attachment, f"Document {number}{Path(attachment.storage_key).suffix}")
        for number, attachment in enumerate(filter(_is_shared, case.attachments), start=1)
    ]


def _is_shared(attachment: models.CaseAttachment) -> bool:
    return attachment.shared_with_expert and attachment.scan_status == "CLEARED"


def _attachments_to_read(
    case: models.Case, *, include_original: bool, viewer_expert_id: str | None
) -> list[AttachmentRead]:
    if include_original:
        return [AttachmentRead.model_validate(attachment) for attachment in case.attachments]
    if viewer_expert_id is None:
        return []
    return [
        AttachmentRead.model_validate(attachment).model_copy(
            # The hash of a document could confirm a guess about its content.
            update={"original_name": name, "sha256": None}
        )
        for attachment, name in expert_attachments(case, viewer_expert_id)
    ]


def case_to_read(
    case: models.Case,
    *,
    include_original: bool,
    viewer_expert_id: str | None = None,
) -> CaseRead:
    """Map a case to its API shape.

    ``include_original`` is for the owning customer and admins only.
    ``viewer_expert_id`` must be passed for every advisor view: an advisor
    only sees their own claim, never other advisors' interest or messages.
    An advisor also gets no provenance or AI executions: a hash of the original
    text next to the anonymised text allows guessing what was removed.
    """
    answer = case.ai_answers[-1] if case.ai_answers else None
    external = case.external_ai_answers[-1] if case.external_ai_answers else None
    sources = []
    if answer:
        seen: set[str] = set()
        for claim in answer.claims:
            for link in claim.source_links:
                if link.source.id not in seen:
                    seen.add(link.source.id)
                    sources.append(link.source)
    return CaseRead(
        id=case.id,
        public_code=case.public_code,
        title=case.title,
        category=case.category,
        specialization_tags=case.specialization_tags,
        client_type=case.client_type,
        tax_year=case.tax_year,
        urgency=case.urgency,
        complexity=case.complexity,
        estimated_minutes_min=case.estimated_minutes_min,
        estimated_minutes_max=case.estimated_minutes_max,
        offered_fee_cents=case.offered_fee_cents,
        deadline_label=case.deadline_label,
        status=case.status,
        brand_id=case.brand_id,
        domain_pack_id=case.domain_pack_id,
        domain_pack_version=case.domain_pack_version,
        topic_id=case.topic_id,
        route=case.route,
        route_reason=case.route_reason,
        referral=case.referral,
        self_help=case.self_help,
        version=case.version,
        created_at=case.created_at,
        published_at=case.published_at,
        summary=case.summary.summary if case.summary else "",
        concrete_question=case.summary.concrete_question if case.summary else "",
        anonymized_description=case.anonymized.anonymized_text if case.anonymized else "",
        original_description=case.raw_inputs[-1].raw_text if include_original and case.raw_inputs else None,
        attachments=_attachments_to_read(
            case, include_original=include_original, viewer_expert_id=viewer_expert_id
        ),
        private_attachment_count=sum(not _is_shared(attachment) for attachment in case.attachments),
        external_ai_answer=external.anonymized_answer_text or None if external else None,
        original_external_ai_answer=external.answer_text if include_original and external else None,
        ai_answer=answer.answer_text if answer else "",
        facts=case.facts,
        issues=case.issues,
        sources=sources,
        provenance=case.provenance if include_original else [],
        ai_executions=case.ai_executions if include_original else [],
        history=case.history,
        claims=[
            claim_to_read(claim)
            for claim in case.claims
            if viewer_expert_id is None or claim.expert_id == viewer_expert_id
        ],
        payment=PaymentRead.model_validate(case.payments[-1]) if case.payments else None,
        reviews=[review_to_read(review) for review in case.reviews],
        information_requests=[
            information_request_to_read(request, include_original=include_original)
            for request in case.information_requests
        ],
        intake_summary=intake_summary(case),
        answer_template=answer_template(case),
    )


def case_to_list_item(case: models.Case) -> CaseListItem:
    return CaseListItem(
        id=case.id,
        public_code=case.public_code,
        title=case.title,
        category=case.category,
        specialization_tags=case.specialization_tags,
        summary=case.summary.summary if case.summary else "",
        client_type=case.client_type,
        tax_year=case.tax_year,
        complexity=case.complexity,
        estimated_minutes_min=case.estimated_minutes_min,
        estimated_minutes_max=case.estimated_minutes_max,
        offered_fee_cents=case.offered_fee_cents,
        deadline_label=case.deadline_label,
        missing_information_count=sum(
            issue.issue_type == "MISSING_FACT" and issue.resolution_status == "OPEN"
            for issue in case.issues
        ),
        status=case.status,
        brand_id=case.brand_id,
        domain_pack_id=case.domain_pack_id,
        domain_pack_version=case.domain_pack_version,
        topic_id=case.topic_id,
        route=case.route,
        route_reason=case.route_reason,
        referral=case.referral,
        self_help=case.self_help,
        created_at=case.created_at,
    )


def list_cases(
    session: Session,
    *,
    brand_id: str,
    status_filter: str | list[str] | None = None,
    customer_id: str | None = None,
) -> list[models.Case]:
    statement = (
        select(models.Case)
        .options(*CASE_LOAD_OPTIONS)
        .where(models.Case.brand_id == brand_id)
        .order_by(models.Case.created_at.desc())
    )
    if isinstance(status_filter, list):
        statement = statement.where(models.Case.status.in_(status_filter))
    elif status_filter:
        statement = statement.where(models.Case.status == status_filter)
    if customer_id:
        statement = statement.where(models.Case.customer_id == customer_id)
    return list(session.scalars(statement).unique())


def list_selected_expert_cases(session: Session, *, brand_id: str, expert_id: str) -> list[models.Case]:
    """Return cases selected for an expert, including active review statuses."""

    statement = (
        select(models.Case)
        .join(models.ExpertClaim, models.ExpertClaim.case_id == models.Case.id)
        .options(*CASE_LOAD_OPTIONS)
        .where(
            models.Case.brand_id == brand_id,
            models.ExpertClaim.expert_id == expert_id,
            models.ExpertClaim.status == "SELECTED",
            models.Case.status.in_(
                {"AWAITING_PAYMENT", *PAID_STATUSES}
            ),
        )
        .order_by(models.Case.created_at.desc())
    )
    return list(session.scalars(statement).unique())
