"""The specialist only gets the texts that the customer checked and confirmed."""

import hashlib
import json

import pytest
from sqlalchemy import select, text

from app import models
from app.db import create_engine_for_url
from app.platform_config import get_registry

ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor"}
ADMIN_HEADERS = {"Authorization": "Bearer demo-admin"}
DEFAULT_QUESTION = get_registry().domain("arbeidsrecht").orientation.default_question

SITUATION = "Mijn chef Karin Jansen van Bakkerij Zoet wil dat ik een vaststellingsovereenkomst teken."
CLEAN_SITUATION = "Mijn chef wil dat ik een vaststellingsovereenkomst teken."
# What intakeToCaseInput in frontend/app/lib/intake-mapper.ts sends.
PAYLOAD = {
    "title": SITUATION[:120],
    "description": SITUATION,
    "question": "",
    "category": "vso",
    "external_ai_answer": "Karin Jansen mag dit niet eisen.",
    "intake_answers": {},
}


def _create(client, **changes) -> dict:
    response = client.post("/api/v1/cases", json=PAYLOAD | changes)
    assert response.status_code == 201, response.text
    return response.json()


def _confirm(client, case_id: str, **texts):
    return client.post(
        f"/api/v1/cases/{case_id}/confirm-structure", json={"anonymisation_confirmed": True, **texts}
    )


def _specialist_view(client, case_id: str):
    """Publish, and return the list and the detail as every specialist gets them."""

    published = client.post(f"/api/v1/admin/cases/{case_id}/publish", headers=ADMIN_HEADERS)
    assert published.status_code == 200, published.text
    board = client.get("/api/v1/jobboard", headers=ADVISOR_HEADERS)
    detail = client.get(f"/api/v1/jobboard/{case_id}", headers=ADVISOR_HEADERS)
    assert board.status_code == detail.status_code == 200
    return board, detail


@pytest.fixture()
def open_question(edit_pack) -> None:
    edit_pack(
        lambda pack: pack["intakeQuestions"].append(
            {"id": "goal", "label": "Wat wilt u bereiken?", "type": "text", "required": False}
        )
    )


def test_removed_name_is_gone_from_every_shared_field(client, open_question) -> None:
    case = _create(
        client,
        question="Moet Karin Jansen dit goedkeuren?",
        intake_answers={"goal": "Rust met Karin Jansen", "legal_insurance": "no"},
    )
    assert {item["id"]: item["free_text"] for item in case["intake_summary"]} == {
        "legal_insurance": False, "goal": True
    }

    confirmed = _confirm(
        client,
        case["id"],
        anonymized_text=CLEAN_SITUATION,
        question="Moet mijn chef dit goedkeuren?",
        external_ai_answer="Uw chef mag dit niet eisen.",
        intake_answers={"goal": "Rust met mijn chef"},
    )
    assert confirmed.status_code == 200, confirmed.text
    board, detail = _specialist_view(client, case["id"])

    for response in (board, detail):
        assert "Karin" not in response.text and "Zoet" not in response.text
    seen = detail.json()
    assert seen["title"] == seen["concrete_question"] == "Moet mijn chef dit goedkeuren?"
    assert seen["anonymized_description"] == seen["summary"] == CLEAN_SITUATION
    assert seen["external_ai_answer"] == "Uw chef mag dit niet eisen."
    assert seen["intake_summary"][-1] == {
        "id": "goal", "label": "Wat wilt u bereiken?", "value": "Rust met mijn chef", "free_text": True
    }
    # The customer sees the same confirmed answer; the original stays on record.
    own = client.get(f"/api/v1/cases/{case['id']}").json()
    assert own["intake_summary"] == seen["intake_summary"]
    assert own["original_description"] == SITUATION
    with client.testing_session() as session:
        raw = session.scalar(select(models.RawCaseInput))
        external = session.scalar(select(models.ExternalAIAnswer))
        audit = session.scalar(
            select(models.AuditLog).where(models.AuditLog.action == "CASE_STRUCTURE_CONFIRMED")
        )
    assert raw.raw_text == SITUATION
    assert raw.concrete_question == "Moet Karin Jansen dit goedkeuren?"
    assert raw.intake_answers["goal"] == "Rust met Karin Jansen"
    assert external.answer_text == PAYLOAD["external_ai_answer"]
    assert audit.metadata_json["edited_fields"] == [
        "anonymized_text", "question", "external_ai_answer", "intake_answers.goal"
    ]


def test_title_never_survives_from_the_first_submission(client) -> None:
    """The real frontend sends a title; without a question it equals the situation."""

    case = _create(client)
    assert "Karin" in case["title"]
    _confirm(client, case["id"], anonymized_text=CLEAN_SITUATION, external_ai_answer="")
    board, detail = _specialist_view(client, case["id"])
    assert board.json()[0]["title"] == CLEAN_SITUATION
    assert "Karin" not in board.text + detail.text
    assert detail.json()["external_ai_answer"] is None

    # Also when nothing is edited, and the default question is not a title.
    unedited = _create(client, title="Eigen titel over Karin", description=CLEAN_SITUATION)
    confirmed = _confirm(client, unedited["id"], question=DEFAULT_QUESTION).json()
    assert confirmed["title"] == CLEAN_SITUATION
    assert confirmed["concrete_question"] == DEFAULT_QUESTION


ILL = (
    "Door mijn burn-out ben ik ziek. Mijn werkgever stuurt mij weg en ik ben bang voor een uitkering. "
    "Ik moet vandaag reageren."
)
NOT_ILL = "Mijn werkgever stuurt mij weg. Ik wil weten wat ik kan doen."
DERIVED = (
    "title", "category", "topic_id", "specialization_tags", "deadline_label", "route", "route_reason",
    "ai_answer", "answer_template", "summary",
)


def test_labels_do_not_tell_what_the_customer_removed(client) -> None:
    case = _create(client, description=ILL, category="unknown", external_ai_answer="")
    assert (case["topic_id"], case["specialization_tags"]) == ("ziekte", ["WW-risico"])
    clean = _create(client, description=NOT_ILL, title="", category="unknown", external_ai_answer="")

    assert _confirm(client, case["id"], anonymized_text=NOT_ILL).status_code == 200
    board, detail = _specialist_view(client, case["id"])

    for word in ("iekte", "ziek", "WW-", "uitkering", "Poortwachter", "poortwachter", "bedrijfsarts"):
        assert word not in board.text + detail.text, word
    seen = detail.json()
    assert {key: seen[key] for key in DERIVED} == {key: clean[key] for key in DERIVED}
    assert [item["description"] for item in seen["issues"]] == [i["description"] for i in clean["issues"]]
    assert [item["title"] for item in seen["sources"]] == [item["title"] for item in clean["sources"]]
    # The price is the one the customer saw.
    assert seen["offered_fee_cents"] == case["offered_fee_cents"]


def test_chosen_topic_and_shown_price_stay(client) -> None:
    long_text = SITUATION + " Dit speelt al een tijd." * 30
    case = _create(client, description=long_text, category="contract")
    assert case["complexity"] == "Gemiddeld"
    confirmed = _confirm(client, case["id"], anonymized_text=CLEAN_SITUATION).json()
    for key in ("topic_id", "category", "complexity", "offered_fee_cents", "answer_template"):
        assert confirmed[key] == case[key], key


def test_derived_topic_brings_its_own_answer_sections(client) -> None:
    case = _create(client, description="Mijn werkgever doet moeilijk over mijn rooster.", category="unknown")
    confirmed = _confirm(client, case["id"], anonymized_text=CLEAN_SITUATION).json()
    assert confirmed["topic_id"] == "vso"
    assert {field["id"] for field in confirmed["answer_template"]} >= {"bedenktermijn", "ww_risk"}


def test_edited_question_can_still_be_referred(client) -> None:
    case = _create(client)
    confirmed = _confirm(client, case["id"], question="Wat moet ik doen met deze dagvaarding?").json()
    assert (confirmed["route"], confirmed["status"]) == ("OUT_OF_SCOPE", "REFERRED")
    assert confirmed["referral"]
    published = client.post(f"/api/v1/admin/cases/{case['id']}/publish", headers=ADMIN_HEADERS)
    assert published.status_code == 409
    history = client.get(f"/api/v1/cases/{case['id']}").json()["history"]
    assert history[-1]["to_status"] == "REFERRED" and "doorverwezen" in history[-1]["reason"]


def test_customer_and_admin_see_the_version_for_specialists(client) -> None:
    case = _create(client)
    url = f"/api/v1/cases/{case['id']}"
    _confirm(client, case["id"], anonymized_text=CLEAN_SITUATION, external_ai_answer="Uw chef mag dit niet.")
    for headers in ({}, ADMIN_HEADERS):
        seen = client.get(url, headers=headers).json()
        assert seen["external_ai_answer"] == "Uw chef mag dit niet."
        assert seen["original_external_ai_answer"] == PAYLOAD["external_ai_answer"]
    detail = _specialist_view(client, case["id"])[1].json()
    assert detail["external_ai_answer"] == "Uw chef mag dit niet."
    assert detail["original_external_ai_answer"] is None


def test_invisible_characters_and_empty_texts_cannot_be_confirmed(client) -> None:
    case = _create(client, description="Mijn bsn is 123\u200b456782 en ik ben ziek.")
    assert "456782" not in case["anonymized_description"]
    assert case["original_description"] == "Mijn bsn is 123\u200b456782 en ik ben ziek."
    for text_ in ("\u200b", ".", "bsn 123\u200b456782 en meer", "bel 0\u200b612345678"):
        assert _confirm(client, case["id"], anonymized_text=text_).status_code == 422, repr(text_)
    assert _confirm(client, case["id"], question="?").status_code == 422
    confirmed = _confirm(client, case["id"], anonymized_text="Mijn chef\u200b wil dat ik teken.").json()
    assert confirmed["anonymized_description"] == "Mijn chef wil dat ik teken."
    assert client.post("/api/v1/cases", json=PAYLOAD | {"description": "\u200b" * 30}).status_code == 422


def test_absent_fields_keep_the_anonymised_value(client) -> None:
    case = _create(
        client, question="Mag ik mailen naar jan@example.nl?", external_ai_answer="Mail jan@example.nl."
    )
    confirmed = _confirm(client, case["id"], question=None, external_ai_answer=None, intake_answers=None)
    assert confirmed.status_code == 200, confirmed.text
    seen = _specialist_view(client, case["id"])[1].json()
    assert seen["concrete_question"] == seen["title"] == "Mag ik mailen naar [E-MAIL]?"
    assert seen["external_ai_answer"] == "Mail [E-MAIL]."


@pytest.mark.parametrize(
    ("texts", "field"),
    [
        ({"anonymized_text": "Mijn bsn is 123456782 en ik ben ziek."}, "De geanonimiseerde tekst"),
        ({"question": "Klopt BE71 0961 2345 6769?"}, "De vraag"),
        ({"external_ai_answer": "Bel 0612345678."}, "Het AI-antwoord"),
        ({"intake_answers": {"goal": "Mail jan@example.nl"}}, "Het antwoord op 'Wat wilt u bereiken?'"),
    ],
)
def test_every_supplied_field_is_checked_and_named(client, open_question, texts: dict, field: str) -> None:
    case = _create(client, intake_answers={"goal": "Rust"})
    refused = _confirm(client, case["id"], **texts)
    assert refused.status_code == 422
    assert refused.json()["detail"].startswith(field)
    assert client.get(f"/api/v1/cases/{case['id']}").json()["summary"] == case["summary"]


def test_only_open_answers_and_existing_texts_can_be_changed(client, open_question) -> None:
    case = _create(client, external_ai_answer="", intake_answers={"goal": "Rust", "legal_insurance": "no"})
    for answers in ({"legal_insurance": "Ja"}, {"onbekend": "x"}):
        assert _confirm(client, case["id"], intake_answers=answers).status_code == 422
    assert _confirm(client, case["id"], external_ai_answer="Nieuw antwoord").status_code == 422
    # An emptied answer is no longer shared.
    cleared = _confirm(client, case["id"], intake_answers={"goal": " "})
    assert [item["id"] for item in cleared.json()["intake_summary"]] == ["legal_insurance"]


def test_open_answers_have_a_maximum_length(client, open_question) -> None:
    case = _create(client, intake_answers={"goal": "a" * 500})
    assert _confirm(client, case["id"], intake_answers={"goal": "a" * 501}).status_code == 422
    refused = client.post("/api/v1/cases", json=PAYLOAD | {"intake_answers": {"goal": "a" * 501}})
    assert refused.status_code == 422
    assert _confirm(client, case["id"], intake_answers={"goal": "b" * 500}).status_code == 200


def test_specialist_gets_no_hash_of_the_original_text(client) -> None:
    description = "Mijn werkgever vroeg mijn bsn: 123456782. Wat nu met mijn ontslag?"
    case = _create(client, description=description)
    assert case["provenance"] and case["ai_executions"]
    _confirm(client, case["id"])
    detail = _specialist_view(client, case["id"])[1]
    for original in (description, PAYLOAD["external_ai_answer"]):
        assert hashlib.sha256(original.encode()).hexdigest() not in detail.text
    assert detail.json()["provenance"] == detail.json()["ai_executions"] == []


# --- texts and the database log ---------------------------------------------------------


def test_database_errors_do_not_repeat_customer_text() -> None:
    engine = create_engine_for_url("sqlite://")
    with engine.connect() as connection, pytest.raises(Exception) as error:
        connection.execute(text("INSERT INTO bestaat_niet VALUES (:tekst)"), {"tekst": "GEHEIME TEKST"})
    assert "bestaat_niet" in str(error.value)
    assert "GEHEIME TEKST" not in str(error.value)


@pytest.mark.parametrize(
    "changes",
    [
        {"external_ai_answer": "GEHEIM\x00tekst"},
        {"intake_answers": {"legal\x00": "no"}},
        {"question": "GEHEIM \ud800 teken"},
        {"intake_answers": {"legal_insurance": "GEHEIM \ud83d"}},
        {"intake_answers": {"\udfff": "no"}},
    ],
)
def test_characters_the_database_cannot_store_are_refused(client, changes: dict) -> None:
    refused = client.post(
        "/api/v1/cases", content=json.dumps(PAYLOAD | changes), headers={"Content-Type": "application/json"}
    )
    assert refused.status_code == 422
    assert "GEHEIM" not in refused.text
    assert set(refused.json()["detail"][0]) == {"type", "loc", "msg"}


def test_unpaired_surrogate_in_an_answer_section_is_refused(client) -> None:
    refused = client.post(
        "/api/v1/cases/onbekend/review",
        content=json.dumps({"answer_sections": {"short_answer": "GEHEIM \ud83d"}}),
        headers={"Content-Type": "application/json", **ADVISOR_HEADERS},
    )
    assert refused.status_code == 422
    assert "GEHEIM" not in refused.text


def test_placeholders_never_make_a_text_longer_than_its_column(client) -> None:
    """SQLite accepts anything; PostgreSQL would answer with a 500."""

    mails = "a@b.nl " * 34
    case = _create(client, title=mails, client_type=mails[:80], urgency=mails[:80], tax_year="a@b.nl c@d.nl")
    columns = models.Case.__table__.c
    for name in ("title", "client_type", "urgency", "tax_year"):
        assert len(case[name]) <= columns[name].type.length
