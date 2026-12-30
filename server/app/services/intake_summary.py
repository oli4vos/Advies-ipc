"""Validate and display answers to a domain pack's own intake questions."""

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
MAX_ANSWER_CHARS = 500


def validate_intake_answers(domain: DomainPack, answers: dict[str, str]) -> dict[str, str]:
    """Keep only valid answers to the pack's own intake questions.

    Advisors see these answers. Choices and dates must therefore have a known
    shape, and free text is anonymised before it is stored.
    """

    questions = {question.id: question for question in domain.intake_questions}
    if unknown := sorted(set(answers) - set(questions)):
        raise HTTPException(status_code=422, detail=f"Onbekende intakevragen: {', '.join(unknown)}")
    cleaned: dict[str, str] = {}
    for key, value in answers.items():
        question, value = questions[key], value.strip()[:MAX_ANSWER_CHARS]
        if not value:
            continue
        if not question.accepts(value):
            raise HTTPException(status_code=422, detail=f"Ongeldig antwoord op de vraag '{question.label}'")
        cleaned[key] = anonymise(value).text if question.type == "text" else value
    return cleaned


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


def intake_summary(case: models.Case) -> list[dict[str, str]]:
    """Answers with readable labels, in the order of the pack's questions.

    The audience is left out because it is already shown as ``client_type``.
    """

    answers = case.intake_answers or {}
    return [
        {"label": question.label, "value": _display(question, answers[question.id])}
        for question in get_domain(case.domain_pack_id).intake_questions
        if question.id != AUDIENCE_QUESTION_ID and answers.get(question.id, UNKNOWN_ANSWER) != UNKNOWN_ANSWER
    ]
