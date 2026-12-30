"""A final answer always has the fixed structure, for every domain pack."""

import pytest
from conftest import complete_sections
from sqlalchemy import select

from app import models
from app.config import Settings
from app.platform_config import get_registry, loader
from app.services.cases import content_hash

ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor"}
ADMIN_HEADERS = {"Authorization": "Bearer demo-admin"}
CORE = ["short_answer", "impact", "action_now", "deadline", "uncertainties", "sources", "more_help"]

VSO = {
    "description": "Mijn werkgever heeft mij een vaststellingsovereenkomst gegeven. Wat moet ik doen?",
    "category": "vso",
}


def _create(client, **payload) -> dict:
    response = client.post("/api/v1/cases", json={**VSO, **payload})
    assert response.status_code == 201, response.text
    return response.json()


def _paid(client, **payload) -> dict:
    case_id = _create(client, **payload)["id"]
    client.post(f"/api/v1/cases/{case_id}/confirm-structure", json={"anonymisation_confirmed": True})
    client.post(f"/api/v1/admin/cases/{case_id}/publish", headers=ADMIN_HEADERS)
    claim = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select")
    paid = client.post(f"/api/v1/cases/{case_id}/pay")
    assert paid.status_code == 200, paid.text
    return paid.json()


def _review(client, case: dict, sections: dict[str, str]):
    return client.post(
        f"/api/v1/cases/{case['id']}/review",
        json={"answer_sections": sections, "notes": "", "items": []},
        headers=ADVISOR_HEADERS,
    )


@pytest.fixture()
def use_brand(monkeypatch):
    def switch(brand_id: str) -> None:
        settings = Settings(brand=brand_id)
        monkeypatch.setattr(loader, "get_settings", lambda: settings)

    return switch


# --- template --------------------------------------------------------------------


def test_template_is_core_plus_the_extras_of_the_topic(client) -> None:
    template = _create(client)["answer_template"]
    assert [field["id"] for field in template] == [*CORE, "bedenktermijn", "ww_risk"]
    assert all(field["label"] and field["help"] for field in template)

    dismissal = _create(client, category="ontslag", description="Ik ben gisteren ontslagen, wat nu?")
    assert [field["id"] for field in dismissal["answer_template"]] == CORE

    unknown = _create(client, category="unknown", description="Ik heb een algemene vraag zonder onderwerp.")
    assert unknown["topic_id"] == "unknown"
    assert [field["id"] for field in unknown["answer_template"]] == CORE


def test_template_follows_the_pack_of_the_case_not_the_active_brand(client, use_brand) -> None:
    case = _paid(client)
    use_brand("fiscale-lijn")

    seen = client.get(f"/api/v1/cases/{case['id']}", headers=ADVISOR_HEADERS).json()

    assert seen["answer_template"] == case["answer_template"]
    assert _review(client, case, complete_sections(case)).status_code == 200


# --- submitting ------------------------------------------------------------------


def test_complete_answer_is_stored_per_section_and_composed(client) -> None:
    case = _paid(client)
    # Reversed input: the contract decides the order, not the client.
    sections = dict(reversed(complete_sections(case, deadline="  Vrijdag  ", ww_risk="Klein").items()))

    response = _review(client, case, sections)

    assert response.status_code == 200, response.text
    review = response.json()["reviews"][0]
    assert [section["id"] for section in review["answer_sections"]] == [*CORE, "bedenktermijn", "ww_risk"]
    assert {"id": "deadline", "label": "Uiterste datum", "text": "Vrijdag"} in review["answer_sections"]
    assert review["final_answer"] == "\n\n".join(
        f"{section['label']}\n{section['text']}" for section in review["answer_sections"]
    )
    customer = client.get(f"/api/v1/cases/{case['id']}").json()
    assert customer["reviews"][0]["answer_sections"] == review["answer_sections"]

    record = next(item for item in customer["provenance"] if item["entity_type"] == "ExpertReview")
    assert record["content_hash"] == content_hash(
        {
            "final_answer": review["final_answer"],
            "answer_sections": review["answer_sections"],
            "notes": "",
            "items": [],
        }
    )


@pytest.mark.parametrize("value", [None, "", "   \n ", "x"])
def test_missing_or_blank_section_is_refused_with_its_label(client, value: str | None) -> None:
    case = _paid(client)
    sections = complete_sections(case)
    for section_id in ("sources", "ww_risk"):
        if value is None:
            del sections[section_id]
        else:
            sections[section_id] = value

    response = _review(client, case, sections)

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert "Bronnen" in detail and "Risico voor een WW-uitkering" in detail
    assert "Kort antwoord" not in detail
    unchanged = client.get(f"/api/v1/cases/{case['id']}").json()
    assert unchanged["status"] == "PAID"
    assert unchanged["reviews"] == []


def test_unknown_and_too_long_sections_are_refused(client) -> None:
    case = _paid(client)

    unknown = _review(client, case, complete_sections(case, bonus="Extra tekst"))
    assert unknown.status_code == 422
    assert "bonus" in unknown.json()["detail"]

    too_long = _review(client, case, complete_sections(case, impact="a" * 5_001))
    assert too_long.status_code == 422
    assert "Wat dit voor u betekent" in too_long.json()["detail"]

    assert _review(client, case, complete_sections(case, impact="a" * 5_000)).status_code == 200


def test_free_final_answer_is_no_longer_accepted(client) -> None:
    case = _paid(client)
    response = client.post(
        f"/api/v1/cases/{case['id']}/review",
        json={"final_answer": "Een vrij geformuleerd antwoord zonder vaste opbouw.", "items": []},
        headers=ADVISOR_HEADERS,
    )
    assert response.status_code == 422


def test_reviews_from_before_the_contract_stay_readable(client) -> None:
    case = _paid(client)
    _review(client, case, complete_sections(case))
    with client.testing_session() as session:
        review = session.scalar(select(models.ExpertReview))
        review.answer_sections = None
        review.final_answer = "Oud antwoord"
        session.commit()

    review = client.get(f"/api/v1/cases/{case['id']}").json()["reviews"][0]

    assert review["answer_sections"] == []
    assert review["final_answer"] == "Oud antwoord"


# --- intake summary ----------------------------------------------------------------


def test_intake_summary_shows_labels_and_dutch_dates_to_the_advisor(client) -> None:
    case = _paid(
        client,
        audience="werknemer",
        intake_answers={
            "deadline_date": "2027-03-01",
            "legal_insurance": "no",
            "has_document": "yes",
            "audience": "werknemer",
        },
    )
    expected = [
        {"label": "Heeft u een document gekregen, zoals een overeenkomst of brief?", "value": "Ja"},
        {"label": "Is er een datum of termijn genoemd?", "value": "1 maart 2027"},
        {"label": "Heeft u een rechtsbijstandverzekering?", "value": "Nee"},
    ]
    assert case["intake_summary"] == expected
    advisor = client.get(f"/api/v1/cases/{case['id']}", headers=ADVISOR_HEADERS).json()
    assert advisor["intake_summary"] == expected


def test_unknown_answers_and_audience_are_left_out(client) -> None:
    case = _create(client, intake_answers={"audience": "werkgever", "legal_insurance": "unknown"})
    assert case["intake_summary"] == []
    assert case["client_type"] == "Werkgever"
    assert _create(client)["intake_summary"] == []


def test_date_answers_cannot_carry_personal_data(client) -> None:
    refused = client.post("/api/v1/cases", json={**VSO, "intake_answers": {"deadline_date": "bel jan@example.nl"}})
    assert refused.status_code == 422

    # A row stored before dates were validated.
    case = _paid(client)
    with client.testing_session() as session:
        session.get(models.Case, case["id"]).intake_answers = {"deadline_date": "bel jan@example.nl"}
        session.commit()
    advisor = client.get(f"/api/v1/cases/{case['id']}", headers=ADVISOR_HEADERS)
    assert "jan@example.nl" not in advisor.text


# --- tax pack ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        ({"intake_answers": {"tax_year": "2025"}}, "2025"),
        ({"intake_answers": {"tax_year": "2025"}, "tax_year": "2024"}, "2024"),
        ({"intake_answers": {"tax_year": "unknown"}}, "Weet ik niet"),
        ({}, "Weet ik niet"),
    ],
)
def test_tax_year_question_fills_the_existing_field(client, use_brand, payload: dict, expected: str) -> None:
    use_brand("fiscale-lijn")
    case = _create(
        client, category="btw", description="Ik heb een vraag over de btw op een factuur.", **payload
    )
    assert case["tax_year"] == expected
    assert [field["id"] for field in case["answer_template"]] == CORE


def test_every_pack_has_a_complete_template_for_every_topic() -> None:
    registry = get_registry()
    for domain in registry.domains.values():
        for topic in domain.topics:
            ids = [section.id for section in registry.platform.answer_template(domain, topic.id)]
            assert ids == [*CORE, *topic.extra_answer_fields]
