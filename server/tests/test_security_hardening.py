"""Regression tests for the security review of December 2026.

Each test pins one closed gap so that it cannot silently reopen.
"""

import pytest
from conftest import complete_sections
from sqlalchemy import event, select, update

from app import models
from app.auth import _may_link_by_email
from app.config import Settings
from app.platform_config import loader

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
    question = {"question": "Kun je ook de brief van je werkgever aanleveren?"}
    refused = client.post(
        f"/api/v1/cases/{case_id}/information-requests", json=question, headers=ADVISOR_HEADERS
    )
    assert refused.status_code == 409, refused.text
    # Cases from before this rule may still have a second request waiting.
    with client.testing_session() as session:
        original = session.get(models.InformationRequest, first["id"])
        extra = models.InformationRequest(
            case_id=case_id,
            expert_id=original.expert_id,
            question=question["question"],
            required_for_assessment=True,
            proposed_fee_delta_cents=3000,
        )
        session.add(extra)
        session.commit()
        second = {"id": extra.id}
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
    while_waiting = client.post(
        f"/api/v1/cases/{case_id}/information-requests", json=question, headers=ADVISOR_HEADERS
    )
    assert while_waiting.status_code == 409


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


def test_review_item_must_refer_to_an_ai_claim_of_the_same_case(client) -> None:
    case_id, other_id = _paid_case(client), _published_case(client)
    with client.testing_session() as session:
        claims = dict(
            session.execute(
                select(models.AIAnswer.case_id, models.AIClaim.id).join(models.AIClaim.answer)
            ).all()
        )
    sections = complete_sections(client.get(f"/api/v1/cases/{case_id}").json())

    def review(claim_id: str):
        item = {"ai_claim_id": claim_id, "dimension": "Feiten", "verdict": "CORRECT"}
        return client.post(
            f"/api/v1/cases/{case_id}/review",
            json={"answer_sections": sections, "items": [item]},
            headers=ADVISOR_HEADERS,
        )

    assert review("bestaat-niet").status_code == 422
    assert review(claims[other_id]).status_code == 422
    assert review(claims[case_id]).status_code == 200


# --- demo values, brands ------------------------------------------------------------


def test_invented_rating_and_score_never_leave_a_demo_environment(client, monkeypatch) -> None:
    case_id = _published_case(client)
    demo = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    assert (demo["expert_rating"], demo["match_score"]) == (4.8, 86)

    monkeypatch.setattr("app.services.cases.get_settings", lambda: PRODUCTION_SETTINGS)
    monkeypatch.setattr("app.services.marketplace.get_settings", lambda: PRODUCTION_SETTINGS)
    client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=SECOND_ADVISOR_HEADERS)

    claims = client.get(f"/api/v1/cases/{case_id}").json()["claims"]
    assert [(item["expert_rating"], item["match_score"]) for item in claims] == [(None, None)] * 2
    with client.testing_session() as session:
        assert sorted(session.scalars(select(models.ExpertClaim.match_score)), key=bool) == [None, 86]


def test_lists_only_hold_cases_of_the_active_brand(client, monkeypatch) -> None:
    case_id = _paid_case(client)
    open_id = _published_case(client)
    lists = (("/api/v1/cases", {}), ("/api/v1/cases", ADMIN_HEADERS), ("/api/v1/jobboard", ADVISOR_HEADERS))
    for url, headers in lists:
        assert {item["id"] for item in client.get(url, headers=headers).json()} == {case_id, open_id}

    settings = Settings(brand="fiscale-lijn")
    monkeypatch.setattr(loader, "get_settings", lambda: settings)

    for url, headers in lists:
        assert client.get(url, headers=headers).json() == []


# --- two requests at the same moment ---------------------------------------------------


@pytest.fixture()
def rival(client):
    """Let another request win between the checks and the first write."""

    pending = []

    def before_flush(session, *_args) -> None:
        if pending:
            action = pending.pop()
            with session.get_bind().begin() as connection:
                action(connection)

    event.listen(client.testing_session, "before_flush", before_flush)
    yield pending.append
    event.remove(client.testing_session, "before_flush", before_flush)


def _raise_version(case_id: str):
    return lambda connection: connection.execute(
        update(models.Case).where(models.Case.id == case_id).values(version=models.Case.version + 1)
    )


def test_double_click_on_interest_gives_a_clean_conflict(client, rival) -> None:
    case_id = _published_case(client)
    client.get("/api/v1/jobboard", headers=ADVISOR_HEADERS)
    with client.testing_session() as session:
        expert_id = session.scalar(select(models.User.id).where(models.User.role == "ADVISOR"))
    rival(
        lambda connection: connection.execute(
            models.ExpertClaim.__table__.insert().values(case_id=case_id, expert_id=expert_id)
        )
    )

    second = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS)

    assert second.status_code == 409
    assert "al interesse" in second.json()["detail"]
    assert len(client.get(f"/api/v1/cases/{case_id}").json()["claims"]) == 1


def test_simultaneous_command_on_the_same_case_gives_a_conflict(client, rival) -> None:
    case_id = _paid_case(client)
    question = {"question": "Kun je de loonstroken van beide werkgevers aanleveren?"}
    sections = complete_sections(client.get(f"/api/v1/cases/{case_id}").json())
    commands = (
        (f"/api/v1/cases/{case_id}/information-requests", question),
        (f"/api/v1/cases/{case_id}/review", {"answer_sections": sections}),
    )
    for url, body in commands:
        rival(_raise_version(case_id))
        refused = client.post(url, json=body, headers=ADVISOR_HEADERS)
        assert refused.status_code == 409, refused.text
        assert "intussen gewijzigd" in refused.json()["detail"]

    case = client.get(f"/api/v1/cases/{case_id}").json()
    assert (case["status"], case["information_requests"], case["reviews"]) == ("PAID", [], [])


def test_double_payment_is_recorded_once(client, rival) -> None:
    case_id = _published_case(client)
    claim = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    rival(_raise_version(case_id))
    assert client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select").status_code == 409
    assert client.get(f"/api/v1/cases/{case_id}").json()["payment"] is None
    assert client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select").status_code == 200

    rival(_raise_version(case_id))
    assert client.post(f"/api/v1/cases/{case_id}/pay").status_code == 409
    assert client.get(f"/api/v1/cases/{case_id}").json()["payment"]["status"] == "PENDING"
    assert client.post(f"/api/v1/cases/{case_id}/pay").status_code == 200


def test_first_visit_with_two_requests_creates_one_user(client, rival) -> None:
    rival(
        lambda connection: connection.execute(
            models.User.__table__.insert().values(
                email="klantdemo@example.test", role="CUSTOMER", display_name="Klantdemo"
            )
        )
    )
    assert client.get("/api/v1/cases").status_code == 200
    with client.testing_session() as session:
        assert len(session.scalars(select(models.User)).all()) == 1
