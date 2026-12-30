"""The fixed structure of every final answer.

Domain-agnostic: the sections come from ``platform.answerContract`` plus the
extra fields that the case's own domain pack names for the case's topic. The
expert fills in every section; the server composes the readable answer.
"""

from fastapi import HTTPException

from .. import models
from ..platform_config import get_domain, get_registry
from ..platform_config.models import AnswerSection

MIN_SECTION_CHARS = 2
MAX_SECTION_CHARS = 5_000


def answer_template(case: models.Case) -> list[AnswerSection]:
    """Sections for this case, from the pack it was created with."""

    return get_registry().platform.answer_template(get_domain(case.domain_pack_id), case.topic_id)


def _reject(message: str) -> HTTPException:
    return HTTPException(status_code=422, detail=message)


def build_answer_sections(case: models.Case, submitted: dict[str, str]) -> list[dict[str, str]]:
    """Validate the submitted texts and return the snapshot to store.

    Labels are stored with the text, so a delivered answer keeps its wording
    when the configuration changes later.
    """

    template = answer_template(case)
    if unknown := sorted(set(submitted) - {section.id for section in template}):
        raise _reject(f"Onbekende onderdelen in het antwoord: {', '.join(unknown)}.")
    texts = {section.id: submitted.get(section.id, "").strip() for section in template}
    if missing := [section.label for section in template if len(texts[section.id]) < MIN_SECTION_CHARS]:
        raise _reject(f"Vul alle onderdelen van het antwoord in. Nog leeg of te kort: {', '.join(missing)}.")
    if too_long := [section.label for section in template if len(texts[section.id]) > MAX_SECTION_CHARS]:
        raise _reject(
            f"Deze onderdelen zijn langer dan {MAX_SECTION_CHARS} tekens: {', '.join(too_long)}."
        )
    return [{"id": section.id, "label": section.label, "text": texts[section.id]} for section in template]


def compose_final_answer(sections: list[dict[str, str]]) -> str:
    return "\n\n".join(f"{section['label']}\n{section['text']}" for section in sections)
