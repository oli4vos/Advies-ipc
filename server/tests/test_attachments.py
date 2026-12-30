import pytest

from app import models
from app.config import get_settings

ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor"}
SECOND_ADVISOR_HEADERS = {"Authorization": "Bearer demo-advisor-2"}
ADMIN_HEADERS = {"Authorization": "Bearer demo-admin"}


PAYLOAD = {
    "title": "Lokale documenttest",
    "description": "Ik wil een fictieve btw-vraag met een document laten beoordelen.",
    "question": "Kan dit document lokaal aan mijn casus worden gekoppeld?",
    "category": "Btw",
    "tax_year": "2025",
    "client_type": "Eenmanszaak",
    "urgency": "Normaal",
    "external_ai_answer": "",
}


def test_customer_upload_is_private_and_metadata_is_exposed_without_path(client, tmp_path, monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "storage_path", str(tmp_path / "private"))

    created = client.post("/api/v1/cases", json=PAYLOAD).json()
    response = client.post(
        f"/api/v1/cases/{created['id']}/attachments",
        files={"file": ("aangifte.txt", b"fictieve inhoud", "text/plain")},
    )

    assert response.status_code == 201, response.text
    attachment = response.json()
    assert attachment["original_name"] == "aangifte.txt"
    assert attachment["size_bytes"] == len(b"fictieve inhoud")
    assert attachment["scan_status"] == "CLEARED"
    assert attachment["sha256"]
    assert list((tmp_path / "private").rglob("*"))
    assert "aangifte.txt" not in str(next((tmp_path / "private").rglob("*")))

    detail = client.get(f"/api/v1/cases/{created['id']}")
    assert detail.status_code == 200
    assert detail.json()["attachments"][0]["original_name"] == "aangifte.txt"

    downloaded = client.get(
        f"/api/v1/cases/{created['id']}/attachments/{attachment['id']}"
    )
    assert downloaded.status_code == 200
    assert downloaded.content == b"fictieve inhoud"


def test_upload_rejects_unsupported_extension(client, tmp_path, monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "storage_path", str(tmp_path / "private"))
    created = client.post("/api/v1/cases", json=PAYLOAD).json()

    response = client.post(
        f"/api/v1/cases/{created['id']}/attachments",
        files={"file": ("malware.exe", b"not executable", "application/octet-stream")},
    )

    assert response.status_code == 415
    private_root = tmp_path / "private"
    assert not any(path.is_file() for path in private_root.rglob("*"))


def test_local_scanner_rejects_eicar_test_signature(client, tmp_path, monkeypatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "storage_path", str(tmp_path / "private"))
    created = client.post("/api/v1/cases", json=PAYLOAD).json()

    response = client.post(
        f"/api/v1/cases/{created['id']}/attachments",
        files={"file": ("eicar.txt", b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE", "text/plain")},
    )

    assert response.status_code == 422
    assert "EICAR" in response.json()["detail"]
    private_root = tmp_path / "private"
    assert not any(path.is_file() for path in private_root.rglob("*"))


# --- what the specialist gets --------------------------------------------------------


@pytest.fixture()
def storage(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "storage_path", str(tmp_path / "private"))


def _upload(client, case_id: str, name: str, share: bool | None = None) -> dict:
    response = client.post(
        f"/api/v1/cases/{case_id}/attachments",
        files={"file": (name, name.encode(), "text/html")},
        data={} if share is None else {"share_with_expert": str(share).lower()},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _selected_case(client) -> str:
    case_id = client.post("/api/v1/cases", json=PAYLOAD).json()["id"]
    client.post(f"/api/v1/cases/{case_id}/confirm-structure", json={"anonymisation_confirmed": True})
    client.post(f"/api/v1/admin/cases/{case_id}/publish", headers=ADMIN_HEADERS)
    claim = client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=ADVISOR_HEADERS).json()
    client.post(f"/api/v1/cases/{case_id}/claims", json={}, headers=SECOND_ADVISOR_HEADERS)
    client.post(f"/api/v1/cases/{case_id}/claims/{claim['id']}/select")
    return case_id


def test_specialist_reads_only_shared_documents_and_only_after_payment(client, storage) -> None:
    case_id = _selected_case(client)
    private = _upload(client, case_id, "loonstrook Karin Jansen.pdf")
    shared = _upload(client, case_id, "vso Karin Jansen.PDF", share=True)
    assert (private["shared_with_expert"], shared["shared_with_expert"]) == (False, True)
    detail, files = f"/api/v1/cases/{case_id}", f"/api/v1/cases/{case_id}/attachments"

    before = client.get(detail, headers=ADVISOR_HEADERS).json()
    assert before["attachments"] == []
    assert before["private_attachment_count"] == 1
    assert client.get(f"{files}/{shared['id']}", headers=ADVISOR_HEADERS).status_code == 403

    assert client.post(f"/api/v1/cases/{case_id}/pay").status_code == 200

    response = client.get(detail, headers=ADVISOR_HEADERS)
    assert "Karin" not in response.text
    after = response.json()
    assert after["private_attachment_count"] == 1
    assert [(item["id"], item["original_name"], item["sha256"]) for item in after["attachments"]] == [
        (shared["id"], "Document 1.pdf", None)
    ]
    download = client.get(f"{files}/{shared['id']}", headers=ADVISOR_HEADERS)
    assert download.status_code == 200
    assert "Document%201.pdf" in download.headers["content-disposition"]
    assert "Karin" not in str(download.headers)
    assert client.get(f"{files}/{private['id']}", headers=ADVISOR_HEADERS).status_code == 404
    assert client.get(f"{files}/{shared['id']}", headers=SECOND_ADVISOR_HEADERS).status_code == 403

    stored = {
        entry["object_id"]: entry["metadata_json"]["shared_with_expert"]
        for entry in client.get("/api/v1/admin/audit-logs", headers=ADMIN_HEADERS).json()
        if entry["action"] == "CASE_ATTACHMENT_STORED"
    }
    assert stored == {private["id"]: False, shared["id"]: True}

    # The customer and the platform keep the original names.
    for headers in ({}, ADMIN_HEADERS):
        own = client.get(detail, headers=headers).json()
        assert [item["original_name"] for item in own["attachments"]] == [
            "loonstrook Karin Jansen.pdf", "vso Karin Jansen.PDF"
        ]
        assert all(item["sha256"] for item in own["attachments"])
        assert client.get(f"{files}/{private['id']}", headers=headers).status_code == 200


def test_shared_document_without_a_clean_scan_stays_hidden(client, storage) -> None:
    case_id = _selected_case(client)
    shared = _upload(client, case_id, "vso.pdf", share=True)
    client.post(f"/api/v1/cases/{case_id}/pay")
    with client.testing_session() as session:
        session.get(models.CaseAttachment, shared["id"]).scan_status = "PENDING_SCAN"
        session.commit()

    seen = client.get(f"/api/v1/cases/{case_id}", headers=ADVISOR_HEADERS).json()

    assert (seen["attachments"], seen["private_attachment_count"]) == ([], 1)
    url = f"/api/v1/cases/{case_id}/attachments/{shared['id']}"
    assert client.get(url, headers=ADVISOR_HEADERS).status_code == 404


def test_file_name_and_type_always_fit_the_database(client, storage) -> None:
    case_id = client.post("/api/v1/cases", json=PAYLOAD).json()["id"]
    stored = _upload(client, case_id, "a" * 400 + ".pdf")
    assert len(stored["original_name"]) == 255 and stored["original_name"].endswith(".pdf")
    # The browser said text/html; the type follows the checked extension.
    assert stored["content_type"] == "application/pdf"
