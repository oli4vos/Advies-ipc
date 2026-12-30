import json
import shutil
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.db import Base, create_engine_for_url, get_session
from app.main import app
from app.platform_config import loader


def complete_sections(case: dict, **texts: str) -> dict[str, str]:
    """A valid text for every section of the case's answer template."""

    return {field["id"]: f"Tekst bij {field['label']}." for field in case["answer_template"]} | texts


@pytest.fixture()
def config_copy(tmp_path) -> Path:
    """A writable copy of /config; tests never touch the real files."""

    target = tmp_path / "config"
    shutil.copytree(get_settings().config_dir, target)
    return target


@pytest.fixture()
def edit_pack(config_copy, monkeypatch):
    """Change the employment pack while the API runs, as a later release of /config would."""

    def edit(change) -> None:
        path = config_copy / "domains" / "arbeidsrecht.json"
        pack = json.loads(path.read_text(encoding="utf-8"))
        change(pack)
        path.write_text(json.dumps(pack), encoding="utf-8")
        loader._cached_registry.cache_clear()
        settings = Settings(config_dir=str(config_copy))
        monkeypatch.setattr(loader, "get_settings", lambda: settings)

    return edit


@pytest.fixture()
def client(tmp_path) -> Generator[TestClient, None, None]:
    database_path = tmp_path / "test.db"
    engine = create_engine_for_url(f"sqlite:///{database_path}")
    testing_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(engine)

    def override_session():
        with testing_session() as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    with TestClient(app, headers={"Authorization": "Bearer demo-customer"}) as test_client:
        test_client.testing_session = testing_session  # type: ignore[attr-defined]
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()
