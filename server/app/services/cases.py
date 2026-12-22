import hashlib
import json
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import models
from ..platform_config import DomainPack, active_brand, get_domain
from ..schemas import (
    CaseCreate,
    CaseListItem,
    CaseRead,
    ClaimRead,
    ExpertReviewRead,
    InformationRequestRead,
    PaymentRead,
)
from .ai_provider import get_case_analysis_provider
from .analysis import derive_title
from .anonymisation import anonymise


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


def _validate_intake_answers(domain: DomainPack, payload: CaseCreate) -> dict[str, str]:
    """Keep only answers to the pack's own intake questions, with valid values.

    Choice answers must be one of the configured options; free text is
    anonymised because it is stored next to advisor-visible case data.
    """

    questions = {question.id: question for question in domain.intake_questions}
    unknown = sorted(set(payload.intake_answers) - set(questions))
    if unknown:
        raise HTTPException(status_code=422, detail=f"Onbekende intakevragen: {', '.join(unknown)}")
    if payload.audience and payload.audience != "unknown" and payload.audience not in {
        audience.id for audience in domain.audiences
    }:
        raise HTTPException(status_code=422, detail="Onbekende doelgroep voor dit domein")
    cleaned: dict[str, str] = {}
    for key, value in payload.intake_answers.items():
        question, value = questions[key], value.strip()[:500]
        if not value:
            continue
        if question.type == "choice" and value not in {option.value for option in question.options or []}:
            raise HTTPException(status_code=422, detail=f"Ongeldig antwoord op intakevraag '{key}'")
        if question.type == "yesno" and value not in {"yes", "no"}:
            raise HTTPException(status_code=422, detail=f"Antwoord op '{key}' moet yes of no zijn")
        cleaned[key] = anonymise(value).text if question.type == "text" else value
    return cleaned


def create_case(session: Session, payload: CaseCreate, *, customer: models.User) -> models.Case:
    anonymized_result = anonymise(payload.description)
    anonymized_title = anonymise(payload.title).text
    anonymized_question = anonymise(payload.question).text
    brand = active_brand()
    domain = get_domain(brand.primary_domain)
    intake_answers = _validate_intake_answers(domain, payload)
    analysis_provider = get_case_analysis_provider()
    analysis = analysis_provider.analyse(
        domain=domain,
        anonymized_text=anonymized_result.text,
        supplied_title=anonymized_title,
        supplied_question=anonymized_question,
        supplied_category=payload.category,
        urgency=payload.urgency,
    )
    initial_status = "REFERRED" if analysis.route == "OUT_OF_SCOPE" else "PENDING_REVIEW"
    client_type = payload.client_type
    if payload.audience:
        client_type = next(
            (audience.label for audience in domain.audiences if audience.id == payload.audience),
            client_type,
        )
    case = models.Case(
        public_code=f"{domain.case_prefix}-{uuid4().hex[:6].upper()}",
        customer_id=customer.id,
        title=analysis.title,
        category=analysis.category,
        specialization_tags=analysis.tags,
        # Free-text fields are shown to advisors on the jobboard, so they pass
        # through the same anonymisation as the description.
        client_type=anonymise(client_type).text,
        tax_year=anonymise(payload.tax_year).text,
        urgency=anonymise(payload.urgency).text,
        complexity=analysis.complexity,
        estimated_minutes_min=analysis.minutes_min,
        estimated_minutes_max=analysis.minutes_max,
        offered_fee_cents=analysis.fee_cents,
        deadline_label=analysis.deadline_label,
        status=initial_status,
        brand_id=brand.id,
        domain_pack_id=domain.id,
        domain_pack_version=domain.version,
        topic_id=analysis.topic_id,
        route=analysis.route,
        route_reason=analysis.route_reason,
        referral=analysis.referral,
        self_help=analysis.self_help,
        intake_answers=intake_answers or None,
    )
    session.add(case)
    session.flush()

    raw_input = models.RawCaseInput(
        case_id=case.id,
        raw_text=payload.description,
        concrete_question=payload.question,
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

    output_payload = {
        "title": analysis.title,
        "category": analysis.category,
        "tags": analysis.tags,
        "summary": analysis.summary,
        "facts": analysis.facts,
        "question": analysis.concrete_question,
        "complexity": analysis.complexity,
        "domain_pack": f"{domain.id}@{domain.version}",
        "topic_id": analysis.topic_id,
        "route": analysis.route,
    }
    ai_execution = models.AIExecution(
        case_id=case.id,
        task_type="STRUCTURE_AND_DRAFT",
        provider=analysis_provider.name,
        model=analysis_provider.model,
        input_snapshot_hash=content_hash(payload.description),
        output_hash=content_hash(output_payload),
    )
    session.add(ai_execution)
    session.flush()

    summary = models.CaseSummary(
        case_id=case.id,
        short_title=analysis.title,
        summary=analysis.summary,
        concrete_question=analysis.concrete_question,
    )
    anonymized = models.AnonymizedCase(
        case_id=case.id,
        anonymized_text=anonymized_result.text,
        detected_entity_counts=anonymized_result.entity_counts,
    )
    session.add_all((summary, anonymized))
    session.flush()

    fact_records: list[models.StructuredFact] = []
    for position, fact in enumerate(analysis.facts, start=1):
        fact_record = models.StructuredFact(
            case_id=case.id,
            position=position,
            label=f"Feit {position}",
            value=fact,
        )
        session.add(fact_record)
        fact_records.append(fact_record)

    for description in analysis.missing_information:
        session.add(
            models.CaseIssue(
                case_id=case.id,
                issue_type="MISSING_FACT",
                severity="MEDIUM",
                description=description,
            )
        )

    source = models.Source(
        title=analysis.source_title,
        source_type=analysis.source_type,
        citation=analysis.source_citation,
        version_or_date=analysis.source_version,
        official=False,
        demo_only=True,
    )
    answer = models.AIAnswer(
        case_id=case.id,
        ai_execution_id=ai_execution.id,
        answer_text=analysis.draft_answer,
    )
    session.add_all((source, answer))
    session.flush()
    claim = models.AIClaim(
        ai_answer_id=answer.id,
        position=1,
        claim_key="orientation-only",
        claim_text=analysis.draft_answer,
        certainty="LOW",
        requires_missing_fact=True,
    )
    session.add(claim)
    session.flush()
    session.add(models.AIClaimSource(claim_id=claim.id, source_id=source.id))

    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=None,
            to_status=initial_status,
            actor_type="CUSTOMER",
            actor_id=customer.id,
            reason=(
                "Vraag valt buiten de afgebakende beoordeling en is doorverwezen: " + analysis.route_reason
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
    _add_provenance(
        session,
        case=case,
        entity_type="CaseSummary",
        entity_id=summary.id,
        origin_type="PLATFORM_AI",
        creation_method="DERIVED",
        schema_version=summary.schema_version,
        value=output_payload,
        ai_execution_id=ai_execution.id,
    )
    for fact_record in fact_records:
        session.flush()
        _add_provenance(
            session,
            case=case,
            entity_type="StructuredFact",
            entity_id=fact_record.id,
            origin_type="PLATFORM_AI",
            creation_method="EXTRACTED",
            schema_version="structured-fact.v1",
            value=fact_record.value,
            ai_execution_id=ai_execution.id,
        )
    _add_provenance(
        session,
        case=case,
        entity_type="AIAnswer",
        entity_id=answer.id,
        origin_type="PLATFORM_AI",
        creation_method="CREATED",
        schema_version=answer.answer_schema_version,
        value=answer.answer_text,
        ai_execution_id=ai_execution.id,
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

    session.commit()
    return get_case_or_404(session, case.id)


def confirm_structure(
    session: Session,
    case: models.Case,
    anonymisation_confirmed: bool = False,
    anonymized_text: str = "",
) -> models.Case:
    if not anonymisation_confirmed:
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
    if anonymized_text:
        residual = anonymise(anonymized_text)
        if residual.entity_counts:
            labels = ", ".join(residual.entity_counts)
            raise HTTPException(
                status_code=422,
                detail=f"De geanonimiseerde tekst bevat nog herkenbare gegevens: {labels}",
            )
        if anonymized_text != case.anonymized.anonymized_text:
            _apply_customer_anonymisation_edit(session, case, anonymized_text)
    case.summary.confirmed_at = datetime.now(timezone.utc)
    for fact in case.facts:
        fact.customer_confirmation = "CONFIRMED"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status="PENDING_REVIEW",
            to_status="PENDING_REVIEW",
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            reason="Klant heeft de gestructureerde feiten en anonimisering bevestigd.",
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
                "anonymisation_edited": bool(anonymized_text),
            },
        )
    )
    session.commit()
    return get_case_or_404(session, case.id)


def _apply_customer_anonymisation_edit(
    session: Session, case: models.Case, anonymized_text: str
) -> None:
    """Rebuild every advisor-visible field derived from the anonymised text.

    Title, summary and facts were derived from the platform's first
    anonymisation. When the customer removes something the automatic
    anonymisation missed, those derived fields must follow; otherwise the
    removed detail stays visible to advisors on the jobboard.
    """

    old_facts = [fact.value for fact in case.facts]
    title_was_derived = bool(old_facts) and case.title == derive_title(old_facts[0])
    analysis = get_case_analysis_provider().analyse(
        # Re-use the pack the case was created with, not today's active one.
        domain=get_domain(case.domain_pack_id),
        anonymized_text=anonymized_text,
        supplied_title="" if title_was_derived else case.title,
        supplied_question=case.summary.concrete_question,
        supplied_category=case.topic_id,
        urgency=case.urgency,
    )
    case.anonymized.anonymized_text = anonymized_text
    case.title = analysis.title
    case.summary.short_title = analysis.title
    case.summary.summary = analysis.summary
    case.facts.clear()
    session.flush()
    for position, fact in enumerate(analysis.facts, start=1):
        case.facts.append(
            models.StructuredFact(
                case_id=case.id,
                position=position,
                label=f"Feit {position}",
                value=fact,
            )
        )
    _add_provenance(
        session,
        case=case,
        entity_type="AnonymizedCase",
        entity_id=case.anonymized.id,
        origin_type="CUSTOMER",
        creation_method="EDITED",
        schema_version="anonymized-case.v1",
        value=anonymized_text,
        producer_user_id=case.customer_id,
    )
    session.expire(case, ["provenance"])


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
    domain = get_domain(case.domain_pack_id)
    topic = domain.topic(case.topic_id)
    expert = domain.vocabulary.expert
    return f"{expert[:1].upper()}{expert[1:]}" + (f" · {topic.label}" if topic else "")


def claim_to_read(claim: models.ExpertClaim) -> ClaimRead:
    return ClaimRead(
        id=claim.id,
        expert_id=claim.expert_id,
        expert_name=claim.expert.display_name,
        expert_specialisation=_specialisation_label(claim.case),
        expert_rating=4.8,
        status=claim.status,
        match_score=claim.match_score,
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
    """
    answer = case.ai_answers[-1] if case.ai_answers else None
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
        attachments=case.attachments if include_original else [],
        external_ai_answer=(
            case.external_ai_answers[-1].answer_text
            if include_original and case.external_ai_answers
            else case.external_ai_answers[-1].anonymized_answer_text
            if case.external_ai_answers
            else None
        ),
        ai_answer=answer.answer_text if answer else "",
        facts=case.facts,
        issues=case.issues,
        sources=sources,
        provenance=case.provenance,
        ai_executions=case.ai_executions,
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
    status_filter: str | list[str] | None = None,
    customer_id: str | None = None,
) -> list[models.Case]:
    statement = select(models.Case).options(*CASE_LOAD_OPTIONS).order_by(models.Case.created_at.desc())
    if isinstance(status_filter, list):
        statement = statement.where(models.Case.status.in_(status_filter))
    elif status_filter:
        statement = statement.where(models.Case.status == status_filter)
    if customer_id:
        statement = statement.where(models.Case.customer_id == customer_id)
    return list(session.scalars(statement).unique())


def list_selected_expert_cases(session: Session, *, expert_id: str) -> list[models.Case]:
    """Return cases selected for an expert, including active review statuses."""

    statement = (
        select(models.Case)
        .join(models.ExpertClaim, models.ExpertClaim.case_id == models.Case.id)
        .options(*CASE_LOAD_OPTIONS)
        .where(
            models.ExpertClaim.expert_id == expert_id,
            models.ExpertClaim.status == "SELECTED",
            models.Case.status.in_(
                [
                    "AWAITING_PAYMENT",
                    "PAID",
                    "IN_REVIEW",
                    "NEEDS_INFORMATION",
                    "AWAITING_INFORMATION_PAYMENT",
                    "ANSWER_SUBMITTED",
                    "DELIVERED",
                ]
            ),
        )
        .order_by(models.Case.created_at.desc())
    )
    return list(session.scalars(statement).unique())
