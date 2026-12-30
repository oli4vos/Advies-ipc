"""Data steps in the migrations; `alembic check` in CI covers the schema."""

import os
import subprocess
import sys
from pathlib import Path

import sqlalchemy as sa

SERVER = Path(__file__).parents[1]
CONFIRMED_AT = "2026-12-01 10:00:00"


def _upgrade(url: str, revision: str) -> None:
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", revision],
        cwd=SERVER, env=os.environ | {"FISCALE_DATABASE_URL": url}, check=True, capture_output=True,
    )


def _insert(connection: sa.Connection, table: str, **values) -> None:
    """Fill the other mandatory columns with a neutral value."""

    for column in sa.inspect(connection).get_columns(table):
        if not column["nullable"]:
            number = isinstance(column["type"], (sa.Integer, sa.Boolean))
            values.setdefault(column["name"], 0 if number else CONFIRMED_AT)
    names = ", ".join(values)
    marks = ", ".join(f":{name}" for name in values)
    connection.execute(sa.text(f"INSERT INTO {table} ({names}) VALUES ({marks})"), values)


def test_unpublished_cases_must_be_confirmed_again(tmp_path) -> None:
    """Before 0010 a confirmation did not cover the title, question and AI answer."""

    url = f"sqlite:///{tmp_path / 'old.db'}"
    _upgrade(url, "0009")
    engine = sa.create_engine(url)
    with engine.begin() as connection:
        for case_id, status in (("open", "PENDING_REVIEW"), ("live", "PUBLISHED")):
            _insert(connection, "cases", id=case_id, public_code=case_id, status=status)
            _insert(connection, "case_summaries", id=case_id, case_id=case_id, confirmed_at=CONFIRMED_AT)
            _insert(
                connection, "structured_facts", id=case_id, case_id=case_id, customer_confirmation="CONFIRMED"
            )

    _upgrade(url, "head")

    with engine.connect() as connection:
        confirmed = dict(connection.execute(sa.text("SELECT case_id, confirmed_at FROM case_summaries")).all())
        facts = dict(connection.execute(sa.text("SELECT case_id, customer_confirmation FROM structured_facts")).all())
    engine.dispose()
    assert confirmed == {"open": None, "live": CONFIRMED_AT}
    assert facts == {"open": "PENDING", "live": "CONFIRMED"}
