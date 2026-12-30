"""The fixed structure of every final answer.

Domain-agnostic: the sections come from ``platform.answerContract`` plus the
extra fields that the case's own domain pack names for the case's topic. The
expert fills in every section; the server composes the readable answer.
"""

from fastapi import HTTPException

from .. import models
from ..platform_config import DomainPack, get_domain, get_registry
from ..platform_config.models import AnswerSection
from .anonymisation import is_readable, visible_text

MAX_SECTION_CHARS = 5_000


def current_template(domain: DomainPack, topic_id: str) -> list[AnswerSection]:
    return get_registry().platform.answer_template(domain, topic_id)


def answer_template(case: models.Case) -> list[AnswerSection]:
    """Sections as they were when the case was created.

    Cases from before migration 0010 have no snapshot and follow the current
    version of their pack.
    """

    if case.answer_template is not None:
        return [AnswerSection(**section) for section in case.answer_template]
    return current_template(get_domain(case.domain_pack_id), case.topic_id)


def _require_known_topic(case: models.Case) -> None:
    """Without a snapshot a renamed topic would silently drop its extra sections."""

    if case.answer_template is None and case.topic_id != get_registry().platform.unknown_topic.id:
        if get_domain(case.domain_pack_id).topic(case.topic_id) is None:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Het onderwerp '{case.topic_id}' van deze vraag staat niet meer in de configuratie. "
                    "Het platform moet dit eerst herstellen."
                ),
            )


def _reject(message: str) -> HTTPException:
    return HTTPException(status_code=422, detail=message)


def build_answer_sections(case: models.Case, submitted: dict[str, str]) -> list[dict[str, str]]:
    """Validate the submitted texts and return the snapshot to store.

    Labels are stored with the text, so a delivered answer keeps its wording
    when the configuration changes later.
    """

    _require_known_topic(case)
    template = answer_template(case)
    if unknown := sorted(set(submitted) - {section.id for section in template}):
        raise _reject(f"Onbekende onderdelen in het antwoord: {', '.join(unknown)}.")
    texts = {section.id: visible_text(submitted.get(section.id, "")).strip() for section in template}
    if missing := [section.label for section in template if not is_readable(texts[section.id])]:
        raise _reject(f"Vul alle onderdelen van het antwoord in. Nog leeg of te kort: {', '.join(missing)}.")
    if too_long := [section.label for section in template if len(texts[section.id]) > MAX_SECTION_CHARS]:
        raise _reject(
            f"Deze onderdelen zijn langer dan {MAX_SECTION_CHARS} tekens: {', '.join(too_long)}."
        )
    return [{"id": section.id, "label": section.label, "text": texts[section.id]} for section in template]


def compose_final_answer(sections: list[dict[str, str]]) -> str:
    return "\n\n".join(f"{section['label']}\n{section['text']}" for section in sections)
