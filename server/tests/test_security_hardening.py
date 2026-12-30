"""Regression tests for the security review of December 2026.

Each test pins one closed gap so that it cannot silently reopen.
"""

import pytest
from conftest import complete_sections
from sqlalchemy import select

from app import models
from app.auth import _may_link_by_email
from app.config import Settings

ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor"}
SECOND_ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor-2"}
ADMIN_HEADERS = {"Authorization": "Bearer demo-admin"}

BASE_PAYLOAD = {
    "title": "Twee werkgevers en loonheffingskorting",
    "description": (
        "Ik werk in 2025 bij twee werkgevers en op beide loonstroken staat "
        "loonheffingskorting. Ik wil weten of ik moet bijbetalen."
    ),
    "question": "Welke actie moet ik nemen?",
    "category": "Loonheffingen",
}

PRODUCTION_SETTINGS = Settings(app_env="production")


def _published_case(client, payload: dict | None = None) -> str:
    created = client.post("/api/v1/cases", json=payload or BASE_PAYLOAD)
    assert created.status_code == 201, created.text
    case_id = created.json()["id"]
    confirmed = client.post(
        f"/api/v1/cases/{case_id}/confirm-structure",
        json={"anonymisation_confirmed": True},
    )
    assert confirmed.status_code == 200, confirmed.text
    published = client.post(f"/api/v1/admin/cases/{case_id}/publish", headers=ADMIN_HEADERS)
    assert published.status_code == 200, published.text
    return case_id


def _paid_case(client) -> str:
    case_id = _published_case(client)
    claim = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select")
    paid = client.post(f"/api/v1/cases/{case_id}/pay")
    assert paid.status_code == 200, paid.text
    return case_id


def _required_information_request(client, case_id: str) -> dict:
    request = client.post(
        f"/api/v1/cases/{case_id}/information-requests",
        json={"question": "Kun je de loonstroken van beide werkgevers aanleveren?", "estimated_extra_minutes": 20},
        headers=ADVISOR_HEADERS,
    )
    assert request.status_code == 201, request.text
    assert request.json()["status"] == "PENDING_PLATFORM_REVIEW"
    return request.json()


# --- configuration -------------------------------------------------------


@pytest.mark.parametrize("app_env", ["prod", "productie", "staging-2"])
def test_unknown_environment_names_are_refused(app_env: str) -> None:
    settings = Settings(app_env=app_env)

    assert settings.is_production_like
    with pytest.raises(RuntimeError, match="FISCALE_APP_ENV"):
        settings.validate_runtime()


def test_environment_name_is_normalised_before_guards_apply() -> None:
    settings = Settings(app_env=" Production ", database_url="sqlite:///demo.db")

    assert settings.environment == "production"
    assert settings.is_production_like
    with pytest.raises(RuntimeError, match="Invalid production configuration"):
        settings.validate_runtime()


# --- payments and demo data ------------------------------------------------


def test_mock_payment_is_refused_outside_demo_environments(client, monkeypatch) -> None:
    case_id = _published_case(client)
    claim = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select")
    monkeypatch.setattr("app.services.marketplace.get_settings", lambda: PRODUCTION_SETTINGS)

    refused = client.post(f"/api/v1/cases/{case_id}/pay")

    assert refused.status_code == 503
    assert client.get(f"/api/v1/cases/{case_id}").json()["status"] == "AWAITING_PAYMENT"


def test_demo_advisor_profiles_are_hidden_outside_demo_environments(client, monkeypatch) -> None:
    monkeypatch.setattr("app.api.get_settings", lambda: PRODUCTION_SETTINGS)

    response = client.get("/api/v1/advisors", headers=ADMIN_HEADERS)

    assert response.status_code == 200
    assert response.json() == []


# --- identity --------------------------------------------------------------


def test_oidc_email_linking_requires_a_verified_email_and_a_real_unbound_account() -> None:
    real = models.User(email="a@example.test", role="CUSTOMER", display_name="A", is_demo=False)
    demo = models.User(email="b@example.test", role="ADVISOR", display_name="B", is_demo=True)
    bound = models.User(
        email="c@example.test",
        role="CUSTOMER",
        display_name="C",
        is_demo=False,
        auth_provider_id="other-subject",
    )

    assert _may_link_by_email(real, {"email_verified": True})
    assert not _may_link_by_email(real, {})
    assert not _may_link_by_email(real, {"email_verified": "true"})
    assert not _may_link_by_email(demo, {"email_verified": True})
    assert not _may_link_by_email(bound, {"email_verified": True})


# --- privacy towards advisors ------------------------------------------------


def test_customer_edit_rebuilds_every_advisor_visible_derived_field(client) -> None:
    payload = {
        **BASE_PAYLOAD,
        "title": "",
        "description": (
            "Pietje Puk werkt sinds 2020 bij ons en krijgt een bonus. "
            "Wij betalen de bonus in december uit via de loonstrook."
        ),
    }
    created = client.post("/api/v1/cases", json=payload).json()
    case_id = created["id"]
    # The automatic anonymisation does not recognise this bare name.
    assert "Pietje Puk" in created["anonymized_description"]
    assert "Pietje Puk" in created["title"]

    edited_text = created["anonymized_description"].replace("Pietje Puk", "[MEDEWERKER]")
    confirmed = client.post(
        f"/api/v1/cases/{case_id}/confirm-structure",
        json={"anonymisation_confirmed": True, "anonymized_text": edited_text},
    )
    assert confirmed.status_code == 200, confirmed.text
    assert any(
        record["entity_type"] == "AnonymizedCase" and record["origin_type"] == "CUSTOMER"
        for record in confirmed.json()["provenance"]
    )
    client.post(f"/api/v1/admin/cases/{case_id}/publish", headers=ADMIN_HEADERS)

    board = client.get("/api/v1/jobboard", headers=ADVISOR_HEADERS)
    detail = client.get(f"/api/v1/jobboard/{case_id}", headers=ADVISOR_HEADERS)

    assert board.status_code == detail.status_code == 200
    assert "Pietje" not in board.text
    assert "Pietje" not in detail.text
    assert all("Pietje" not in fact["value"] for fact in detail.json()["facts"])


def test_free_text_case_fields_are_anonymised_before_advisors_see_them(client) -> None:
    case_id = _published_case(
        client,
        {**BASE_PAYLOAD, "client_type": "jan@example.nl", "urgency": "bel 0612345678"},
    )

    board = client.get("/api/v1/jobboard", headers=ADVISOR_HEADERS)
    detail = client.get(f"/api/v1/jobboard/{case_id}", headers=ADVISOR_HEADERS)

    for response in (board, detail):
        assert "jan@example.nl" not in response.text
        assert "0612345678" not in response.text


def test_advisors_only_see_their_own_claim(client) -> None:
    case_id = _published_case(client)
    first = client.post(
        f"/api/v1/cases/{case_id}/claims",
        json={"message": "Bericht van adviseur een"},
        headers=ADVISOR_HEADERS,
    )
    second = client.post(
        f"/api/v1/cases/{case_id}/claims",
        json={"message": "Bericht van adviseur twee"},
        headers=SECOND_ADVISOR_HEADERS,
    )
    assert first.status_code == second.status_code == 201

    first_view = client.get(f"/api/v1/jobboard/{case_id}", headers=ADVISOR_HEADERS).json()
    second_view = client.get(f"/api/v1/jobboard/{case_id}", headers=SECOND_ADVISOR_HEADERS).json()
    customer_view = client.get(f"/api/v1/cases/{case_id}").json()

    assert [claim["id"] for claim in first_view["claims"]] == [first.json()["id"]]
    assert [claim["id"] for claim in second_view["claims"]] == [second.json()["id"]]
    assert len(customer_view["claims"]) == 2


def test_customer_information_answer_is_anonymised_for_the_advisor(client) -> None:
    case_id = _paid_case(client)
    info = _required_information_request(client, case_id)
    client.post(
        f"/api/v1/admin/cases/{case_id}/information-requests/{info['id']}/decision",
        json={"approve": True, "approved_fee_delta_cents": 3000},
        headers=ADMIN_HEADERS,
    )
    answered = client.post(
        f"/api/v1/cases/{case_id}/information-requests/{info['id']}/answer",
        json={"answer": "Mail de loonstroken naar jan@example.nl, dat is mijn adres."},
    )
    assert answered.status_code == 200, answered.text

    advisor_view = client.get(f"/api/v1/cases/{case_id}", headers=ADVISOR_HEADERS)
    customer_view = client.get(f"/api/v1/cases/{case_id}")

    assert advisor_view.status_code == 200
    assert "jan@example.nl" not in advisor_view.text
    assert "jan@example.nl" in customer_view.json()["information_requests"][-1]["customer_answer"]


# --- workflow integrity --------------------------------------------------------


def test_admin_cannot_reopen_a_delivered_case_through_a_pending_request(client) -> None:
    case_id = _paid_case(client)
    info = _required_information_request(client, case_id)
    delivered = client.post(
        f"/api/v1/cases/{case_id}/review",
        json={
            "answer_sections": complete_sections(
                client.get(f"/api/v1/cases/{case_id}").json(),
                short_answer="Laat de korting bij één werkgever toepassen en controleer de aangifte.",
            ),
            "items": [],
        },
        headers=ADVISOR_HEADERS,
    )
    assert delivered.json()["status"] == "DELIVERED"

    late_approval = client.post(
        f"/api/v1/admin/cases/{case_id}/information-requests/{info['id']}/decision",
        json={"approve": True, "approved_fee_delta_cents": 3000},
        headers=ADMIN_HEADERS,
    )

    assert late_approval.status_code == 409
    case = client.get(f"/api/v1/cases/{case_id}").json()
    assert case["status"] == "DELIVERED"
    assert case["payment"]["status"] == "PAID"


def test_only_one_information_request_can_be_open_at_a_time(client) -> None:
    case_id = _paid_case(client)
    first = _required_information_request(client, case_id)
    second = _required_information_request(client, case_id)
    approved = client.post(
        f"/api/v1/admin/cases/{case_id}/information-requests/{first['id']}/decision",
        json={"approve": True, "approved_fee_delta_cents": 3000},
        headers=ADMIN_HEADERS,
    )
    assert approved.status_code == 200, approved.text

    second_approval = client.post(
        f"/api/v1/admin/cases/{case_id}/information-requests/{second['id']}/decision",
        json={"approve": True, "approved_fee_delta_cents": 3000},
        headers=ADMIN_HEADERS,
    )

    assert second_approval.status_code == 409


def test_publication_records_the_acting_admin(client) -> None:
    case_id = _published_case(client)

    with client.testing_session() as session:
        admin = session.scalar(
            select(models.User).where(models.User.email == "beheerdersdemo@example.test")
        )
        audit = session.scalar(
            select(models.AuditLog).where(
                models.AuditLog.action == "CASE_PUBLISHED",
                models.AuditLog.object_id == case_id,
            )
        )
        history = session.scalar(
            select(models.CaseStatusHistory).where(
                models.CaseStatusHistory.case_id == case_id,
                models.CaseStatusHistory.to_status == "PUBLISHED",
            )
        )

    assert admin is not None
    assert audit.actor_id == admin.id
    assert history.actor_id == admin.id
