from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models
from ..auth import DEMO_EXPERT_TOKEN, ensure_demo_actor
from ..config import get_settings
from ..schemas import (
    ClaimCreate,
    ExpertReviewCreate,
    InformationAnswerCreate,
    InformationRequestDecision,
    InformationRequestCreate,
)
from ..platform_config import get_domain
from .analysis import evaluate_information_need
from .answer_contract import build_answer_sections, compose_final_answer
from .cases import _add_provenance, get_case_or_404


def now() -> datetime:
    return datetime.now(timezone.utc)


OPEN_INFORMATION_REQUEST_STATUSES = (
    "PENDING_PLATFORM_REVIEW",
    "PENDING_CUSTOMER",
    "ANSWERED",
    "AWAITING_PAYMENT",
)


def require_mock_payments_allowed() -> None:
    """Mock payments grant paid status without moving money.

    They exist only for the local MVP and the demo. Outside demo environments
    the platform refuses until a real payment provider with verified webhooks
    is integrated; see docs/PRODUCTION-READINESS.md.
    """

    if not get_settings().is_demo_env:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Betalen is nog niet beschikbaar: er is geen betaalprovider gekoppeld.",
        )


def ensure_demo_expert(session: Session) -> models.User:
    return ensure_demo_actor(session, DEMO_EXPERT_TOKEN).user


def request_information(
    session: Session,
    case: models.Case,
    payload: InformationRequestCreate,
    *,
    expert: models.User,
) -> models.InformationRequest:
    if case.status not in {"PAID", "IN_REVIEW"}:
        raise HTTPException(status_code=409, detail="Aanvullende vragen kunnen nu niet worden gesteld")
    selected = session.scalar(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.status == "SELECTED",
        )
    )
    if selected is None:
        raise HTTPException(status_code=409, detail="Er is nog geen adviseur gekozen")
    if selected.expert_id != expert.id:
        raise HTTPException(status_code=403, detail="Alleen de gekozen adviseur kan informatie vragen")
    if any(item.status in OPEN_INFORMATION_REQUEST_STATUSES for item in case.information_requests):
        raise HTTPException(
            status_code=409,
            detail="Er loopt al een informatievraag voor deze casus. Wacht tot die is afgehandeld.",
        )
    required, confidence, fee_delta, rationale = evaluate_information_need(
        domain=get_domain(case.domain_pack_id),
        question=payload.question,
        estimated_extra_minutes=payload.estimated_extra_minutes,
    )
    info_request = models.InformationRequest(
        case_id=case.id,
        expert_id=expert.id,
        status="PENDING_PLATFORM_REVIEW" if required else "DECLINED",
        question=payload.question,
        rationale=rationale,
        required_for_assessment=required,
        evaluation_origin="RULE_ENGINE",
        evaluation_confidence=confidence,
        proposed_fee_delta_cents=fee_delta,
        approved_fee_delta_cents=0,
        evaluated_at=now(),
    )
    session.add(info_request)
    case.version += 1
    session.flush()
    session.add(
        models.AuditLog(
            actor_type="SYSTEM",
            action="INFORMATION_REQUEST_EVALUATED",
            object_type="InformationRequest",
            object_id=info_request.id,
            metadata_json={
                "case_id": case.id,
                "required_for_assessment": required,
                "evaluation_origin": "RULE_ENGINE",
                "confidence": confidence,
                "proposed_fee_delta_cents": fee_delta,
            },
        )
    )
    _add_provenance(
        session,
        case=case,
        entity_type="InformationRequest",
        entity_id=info_request.id,
        origin_type="SYSTEM_RULE",
        creation_method="EVALUATED",
        schema_version="information-request.v1",
        value={"question": payload.question, "required": required, "proposed_fee_delta_cents": fee_delta},
    )
    session.expire(case, ["information_requests", "history", "provenance"])
    session.commit()
    return get_case_or_404(session, case.id).information_requests[-1]


def decide_information_request(
    session: Session,
    case: models.Case,
    request_id: str,
    payload: InformationRequestDecision,
    *,
    admin: models.User,
) -> models.Case:
    info_request = session.scalar(
        select(models.InformationRequest).where(
            models.InformationRequest.id == request_id,
            models.InformationRequest.case_id == case.id,
        )
    )
    if info_request is None or info_request.status != "PENDING_PLATFORM_REVIEW":
        raise HTTPException(status_code=409, detail="Deze informatievraag wacht niet op platformcontrole")
    if payload.approve and case.status not in {"PAID", "IN_REVIEW"}:
        # A delivered, cancelled or otherwise moved-on case may never be
        # reopened by approving an information request that is still pending.
        raise HTTPException(
            status_code=409,
            detail="De casus staat niet meer open voor aanvullende informatie.",
        )
    if payload.approve and any(
        # Older cases may still have several requests waiting for a decision.
        other.id != info_request.id
        and other.status in OPEN_INFORMATION_REQUEST_STATUSES
        and other.status != "PENDING_PLATFORM_REVIEW"
        for other in case.information_requests
    ):
        raise HTTPException(
            status_code=409,
            detail="Er loopt al een aanvullende informatievraag voor deze casus.",
        )
    if payload.approve and not info_request.required_for_assessment:
        raise HTTPException(status_code=409, detail="Alleen noodzakelijke vragen kunnen worden goedgekeurd")
    minimum = get_domain(case.domain_pack_id).pricing.information_fee.min_cents
    if payload.approve and not minimum <= payload.approved_fee_delta_cents <= info_request.proposed_fee_delta_cents:
        raise HTTPException(
            status_code=422,
            detail=(
                "De goedgekeurde toeslag moet tussen "
                + f"€{minimum / 100:.2f}".replace(".", ",")
                + " en het voorgestelde bedrag liggen."
            ),
        )

    case.version += 1
    info_request.platform_decided_by = admin.id
    info_request.platform_decided_at = now()
    info_request.platform_decision_note = payload.decision_note
    if payload.approve:
        info_request.status = "PENDING_CUSTOMER"
        info_request.approved_fee_delta_cents = payload.approved_fee_delta_cents
        previous = case.status
        case.status = "NEEDS_INFORMATION"
        session.add(
            models.CaseStatusHistory(
                case_id=case.id,
                from_status=previous,
                to_status=case.status,
                actor_type="ADMIN",
                actor_id=admin.id,
                reason="Platform keurde de noodzakelijke informatievraag en toeslag goed.",
            )
        )
        action = "INFORMATION_REQUEST_APPROVED"
    else:
        info_request.status = "DECLINED"
        info_request.required_for_assessment = False
        info_request.approved_fee_delta_cents = 0
        action = "INFORMATION_REQUEST_DECLINED"

    session.add(
        models.AuditLog(
            actor_type="ADMIN",
            actor_id=admin.id,
            action=action,
            object_type="InformationRequest",
            object_id=info_request.id,
            metadata_json={
                "case_id": case.id,
                "approved_fee_delta_cents": info_request.approved_fee_delta_cents,
            },
        )
    )
    _add_provenance(
        session,
        case=case,
        entity_type="InformationRequestDecision",
        entity_id=info_request.id,
        origin_type="HUMAN_REVIEW",
        creation_method="CREATED",
        schema_version="information-request-decision.v1",
        value={"approved": payload.approve, "fee_delta_cents": info_request.approved_fee_delta_cents},
        producer_user_id=admin.id,
    )
    session.expire(case, ["information_requests", "history", "provenance"])
    session.commit()
    return get_case_or_404(session, case.id)


def answer_information(
    session: Session,
    case: models.Case,
    request_id: str,
    payload: InformationAnswerCreate,
) -> models.Case:
    if case.status != "NEEDS_INFORMATION":
        raise HTTPException(status_code=409, detail="Deze casus wacht niet op aanvullende informatie")
    info_request = session.scalar(
        select(models.InformationRequest).where(
            models.InformationRequest.id == request_id,
            models.InformationRequest.case_id == case.id,
        )
    )
    if info_request is None or info_request.status != "PENDING_CUSTOMER":
        raise HTTPException(status_code=409, detail="Deze informatievraag kan niet worden beantwoord")
    info_request.customer_answer = payload.answer
    info_request.answered_at = now()
    info_request.status = "ANSWERED"
    case.version += 1
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            action="INFORMATION_ANSWERED",
            object_type="InformationRequest",
            object_id=info_request.id,
            metadata_json={"case_id": case.id},
        )
    )
    _add_provenance(
        session,
        case=case,
        entity_type="InformationAnswer",
        entity_id=info_request.id,
        origin_type="CUSTOMER",
        creation_method="CREATED",
        schema_version="information-answer.v1",
        value=payload.answer,
        producer_user_id=case.customer_id,
    )
    session.expire(case, ["information_requests", "provenance"])
    session.commit()
    return get_case_or_404(session, case.id)


def accept_information_fee(
    session: Session, case: models.Case, request_id: str
) -> models.Case:
    info_request = session.scalar(
        select(models.InformationRequest).where(
            models.InformationRequest.id == request_id,
            models.InformationRequest.case_id == case.id,
        )
    )
    if case.status != "NEEDS_INFORMATION" or info_request is None:
        raise HTTPException(status_code=409, detail="Deze informatievraag kan niet worden geaccepteerd")
    if info_request.status != "ANSWERED" or not info_request.required_for_assessment:
        raise HTTPException(status_code=409, detail="De klant moet eerst antwoorden op een noodzakelijke vraag")
    if info_request.approved_fee_delta_cents <= 0:
        raise HTTPException(status_code=409, detail="De toeslag is nog niet door het platform goedgekeurd")
    info_request.status = "AWAITING_PAYMENT"
    info_request.accepted_at = now()
    payment = models.Payment(
        case_id=case.id,
        customer_id=case.customer_id,
        amount_cents=info_request.approved_fee_delta_cents,
        status="PENDING",
        provider="mock",
        payment_type="INFORMATION_REQUEST",
        information_request_id=info_request.id,
    )
    session.add(payment)
    case.status = "AWAITING_INFORMATION_PAYMENT"
    case.version += 1
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            action="INFORMATION_FEE_ACCEPTED",
            object_type="InformationRequest",
            object_id=info_request.id,
            metadata_json={"case_id": case.id, "amount_cents": payment.amount_cents},
        )
    )
    session.flush()
    session.expire(case, ["information_requests", "payments"])
    session.commit()
    return get_case_or_404(session, case.id)


def claim_case(
    session: Session, case: models.Case, payload: ClaimCreate, *, expert: models.User
) -> models.ExpertClaim:
    if case.status not in {"PUBLISHED", "CLAIMED"}:
        raise HTTPException(status_code=409, detail="Deze casus staat niet meer open voor claims")
    existing = session.scalar(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.expert_id == expert.id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Deze adviseur heeft al interesse getoond")
    active_claims = session.scalars(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.status == "PENDING_CUSTOMER",
        )
    ).all()
    if len(active_claims) >= 3:
        raise HTTPException(status_code=409, detail="Het maximum van drie adviseurs is bereikt")

    claim = models.ExpertClaim(
        case_id=case.id,
        expert_id=expert.id,
        status="PENDING_CUSTOMER",
        # Invented score for the demo, until expert profiles carry specialisms.
        match_score=(86 if case.topic_id != "unknown" else 78) if get_settings().is_demo_env else None,
        message=payload.message,
    )
    session.add(claim)
    try:
        session.flush()
    except IntegrityError as exc:
        # A double click: the other request stored the claim after our check.
        session.rollback()
        raise HTTPException(status_code=409, detail="Deze adviseur heeft al interesse getoond") from exc
    previous = case.status
    case.status = "CLAIMED"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=previous,
            to_status=case.status,
            actor_type="ADVISOR",
            actor_id=expert.id,
            reason="Adviseur heeft interesse getoond; klant kan adviseur kiezen.",
        )
    )
    session.add(
        models.AuditLog(
            actor_type="ADVISOR",
            actor_id=expert.id,
            action="EXPERT_CLAIM_CREATED",
            object_type="ExpertClaim",
            object_id=claim.id,
            metadata_json={"case_id": case.id, "match_score": claim.match_score},
        )
    )
    session.expire(case, ["claims"])
    session.commit()
    return get_claim_or_404(session, claim.id)


def get_claim_or_404(session: Session, claim_id: str) -> models.ExpertClaim:
    claim = session.scalar(
        select(models.ExpertClaim).where(models.ExpertClaim.id == claim_id)
    )
    if claim is None:
        raise HTTPException(status_code=404, detail="Claim niet gevonden")
    return claim


def select_claim(session: Session, case: models.Case, claim_id: str) -> models.Case:
    if case.status != "CLAIMED":
        raise HTTPException(status_code=409, detail="De casus wacht niet op een adviseurskeuze")
    selected = get_claim_or_404(session, claim_id)
    if selected.case_id != case.id or selected.status != "PENDING_CUSTOMER":
        raise HTTPException(status_code=409, detail="Deze claim kan niet worden gekozen")

    selected.status = "SELECTED"
    selected.selected_at = now()
    other_claims = session.scalars(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.id != selected.id,
            models.ExpertClaim.status == "PENDING_CUSTOMER",
        )
    ).all()
    for claim in other_claims:
        claim.status = "REJECTED"

    payment = models.Payment(
        case_id=case.id,
        customer_id=case.customer_id,
        amount_cents=case.offered_fee_cents,
        status="PENDING",
        provider="mock",
    )
    session.add(payment)
    previous = case.status
    case.status = "AWAITING_PAYMENT"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=previous,
            to_status=case.status,
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            reason="Klant heeft een adviseur gekozen; mockbetaling staat klaar.",
        )
    )
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            action="EXPERT_SELECTED",
            object_type="Case",
            object_id=case.id,
            metadata_json={"claim_id": selected.id, "payment_id": payment.id},
        )
    )
    session.flush()
    session.expire(case, ["claims", "payments"])
    session.commit()
    return get_case_or_404(session, case.id)


def pay_case(session: Session, case: models.Case) -> models.Case:
    require_mock_payments_allowed()
    if case.status not in {"AWAITING_PAYMENT", "AWAITING_INFORMATION_PAYMENT"}:
        raise HTTPException(status_code=409, detail="Voor deze casus staat geen betaling klaar")
    expected_type = (
        "INFORMATION_REQUEST" if case.status == "AWAITING_INFORMATION_PAYMENT" else "BASE_CASE"
    )
    payment = session.scalar(
        select(models.Payment)
        .where(
            models.Payment.case_id == case.id,
            models.Payment.status == "PENDING",
            models.Payment.payment_type == expected_type,
        )
        .order_by(models.Payment.created_at.desc())
    )
    if payment is None:
        raise HTTPException(status_code=409, detail="Betaling niet gevonden")
    payment.status = "PAID"
    payment.paid_at = now()
    previous = case.status
    information_payment = payment.payment_type == "INFORMATION_REQUEST"
    case.status = "IN_REVIEW" if information_payment else "PAID"
    if information_payment and payment.information_request is not None:
        payment.information_request.status = "PAYMENT_RECEIVED"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=previous,
            to_status=case.status,
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            reason=(
                "Mockbetaling voor noodzakelijke aanvullende beoordeling ontvangen."
                if information_payment
                else "Mockbetaling ontvangen; adviseur kan de review starten."
            ),
        )
    )
    session.add(
        models.AuditLog(
            actor_type="CUSTOMER",
            actor_id=case.customer_id,
            action="MOCK_PAYMENT_PAID",
            object_type="Payment",
            object_id=payment.id,
            metadata_json={
                "case_id": case.id,
                "amount_cents": payment.amount_cents,
                "payment_type": payment.payment_type,
            },
        )
    )
    session.expire(case, ["payments", "information_requests"])
    session.commit()
    return get_case_or_404(session, case.id)


def submit_review(
    session: Session, case: models.Case, payload: ExpertReviewCreate, *, expert: models.User
) -> models.Case:
    if case.status not in {"PAID", "IN_REVIEW"}:
        raise HTTPException(status_code=409, detail="De adviseur kan deze casus nog niet reviewen")
    selected = session.scalar(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.status == "SELECTED",
        )
    )
    if selected is None:
        raise HTTPException(status_code=409, detail="Er is nog geen adviseur gekozen")
    if selected.expert_id != expert.id:
        raise HTTPException(status_code=403, detail="Alleen de gekozen adviseur kan reviewen")

    known_claims = {claim.id for answer in case.ai_answers for claim in answer.claims}
    if any(item.ai_claim_id is not None and item.ai_claim_id not in known_claims for item in payload.items):
        raise HTTPException(status_code=422, detail="Een beoordeeld AI-onderdeel hoort niet bij deze vraag")
    answer_sections = build_answer_sections(case, payload.answer_sections)
    final_answer = compose_final_answer(answer_sections)
    review = models.ExpertReview(
        case_id=case.id,
        expert_id=expert.id,
        claim_id=selected.id,
        final_answer=final_answer,
        answer_sections=answer_sections,
        notes=payload.notes,
    )
    session.add(review)
    session.flush()
    for position, item in enumerate(payload.items, start=1):
        session.add(
            models.ExpertReviewItem(
                review_id=review.id,
                ai_claim_id=item.ai_claim_id,
                position=position,
                dimension=item.dimension,
                verdict=item.verdict,
                comment=item.comment,
            )
        )
    previous = case.status
    case.status = "DELIVERED"
    case.version += 1
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status=previous,
            to_status="ANSWER_SUBMITTED",
            actor_type="ADVISOR",
            actor_id=selected.expert_id,
            reason="Adviseur heeft AI-conclusies beoordeeld en een definitief antwoord ingediend.",
        )
    )
    session.add(
        models.CaseStatusHistory(
            case_id=case.id,
            from_status="ANSWER_SUBMITTED",
            to_status="DELIVERED",
            actor_type="SYSTEM",
            reason="Gecontroleerd antwoord is beschikbaar voor de klant.",
        )
    )
    session.add(
        models.AuditLog(
            actor_type="ADVISOR",
            actor_id=selected.expert_id,
            action="EXPERT_REVIEW_SUBMITTED",
            object_type="ExpertReview",
            object_id=review.id,
            metadata_json={"case_id": case.id, "feedback_items": len(payload.items)},
        )
    )
    _add_provenance(
        session,
        case=case,
        entity_type="ExpertReview",
        entity_id=review.id,
        origin_type="HUMAN_FEEDBACK",
        creation_method="CREATED",
        schema_version="expert-review.v2",
        value={
            "final_answer": final_answer,
            "answer_sections": answer_sections,
            "notes": payload.notes,
            "items": [item.model_dump() for item in payload.items],
        },
        producer_user_id=selected.expert_id,
    )
    session.expire(case, ["claims", "reviews", "provenance"])
    session.commit()
    return get_case_or_404(session, case.id)
