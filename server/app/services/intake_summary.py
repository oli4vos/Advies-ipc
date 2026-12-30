"""Validate and display answers to a domain pack's own intake questions."""

from typing import Any

from fastapi import HTTPException

from .. import models
from ..platform_config import DomainPack, get_domain
from ..platform_config.models import (
    AUDIENCE_QUESTION_ID,
    UNKNOWN_ANSWER,
    YES_NO_LABELS,
    IntakeQuestion,
    parse_intake_date,
)
from .anonymisation import anonymise

DUTCH_MONTHS = (
    "januari", "februari", "maart", "april", "mei", "juni",
    "juli", "augustus", "september", "oktober", "november", "december",
)


def validate_intake_answers(domain: DomainPack, answers: dict[str, str]) -> dict[str, str]:
    """Keep only valid answers to the pack's own intake questions, as typed.

    Choices and dates must have a known shape. Free text still has to go
    through ``anonymise_intake_answers`` before anyone else may read it.
    """

    questions = {question.id: question for question in domain.intake_questions}
    if unknown := sorted(set(answers) - set(questions)):
        raise HTTPException(status_code=422, detail=f"Onbekende intakevragen: {', '.join(unknown)}")
    cleaned: dict[str, str] = {}
    for key, value in answers.items():
        question, value = questions[key], value.strip()
        if not value:
            continue
        if not question.accepts(value):
            raise HTTPException(status_code=422, detail=f"Ongeldig antwoord op de vraag '{question.label}'")
        cleaned[key] = value
    return cleaned


def anonymise_intake_answers(domain: DomainPack, answers: dict[str, str]) -> dict[str, str]:
    free_text = {question.id for question in domain.intake_questions if question.type == "text"}
    return {key: anonymise(value).text if key in free_text else value for key, value in answers.items()}


def _display(question: IntakeQuestion, value: str) -> str:
    if question.type == "choice":
        label = next((option.label for option in question.options or [] if option.value == value), None)
        if label is not None:
            return label
    elif question.type == "yesno" and value in YES_NO_LABELS:
        return YES_NO_LABELS[value]
    elif question.type == "date" and (day := parse_intake_date(value)):
        return f"{day.day} {DUTCH_MONTHS[day.month - 1]} {day.year}"
    # Free text, or a value stored before the pack or its validation changed.
    return anonymise(value).text


def labelled_answers(domain: DomainPack, answers: dict[str, str]) -> list[dict[str, Any]]:
    """Answers with readable labels, in the order of the pack's questions.

    The audience is left out because it is already shown as ``client_type``.
    """

    return [
        {
            "id": question.id,
            "label": question.label,
            "value": _display(question, answers[question.id]),
            "free_text": question.type == "text",
        }
        for question in domain.intake_questions
        if question.id != AUDIENCE_QUESTION_ID and answers.get(question.id, UNKNOWN_ANSWER) != UNKNOWN_ANSWER
    ]


def intake_summary(case: models.Case) -> list[dict[str, Any]]:
    """The labelled answers as they were at creation, or as the customer confirmed them.

    Cases from before migration 0010 have no snapshot and follow the current
    version of their pack.
    """

    if case.intake_snapshot is not None:
        return case.intake_snapshot
    return labelled_answers(get_domain(case.domain_pack_id), case.intake_answers or {})
