"""Record brand, domain pack, topic and triage route on every case.

Existing rows were created by the first (tax) MVP, so they are back-filled
with the parked ``fiscaal`` pack and the ``fiscale-lijn`` brand.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BACKFILL = {
    "brand_id": "fiscale-lijn",
    "domain_pack_id": "fiscaal",
    "domain_pack_version": "0.1.0",
    "topic_id": "unknown",
    "route": "EXPERT",
    "route_reason": "",
}


def upgrade() -> None:
    with op.batch_alter_table("cases") as batch:
        batch.add_column(sa.Column("brand_id", sa.String(length=64), nullable=False, server_default=BACKFILL["brand_id"]))
        batch.add_column(sa.Column("domain_pack_id", sa.String(length=64), nullable=False, server_default=BACKFILL["domain_pack_id"]))
        batch.add_column(sa.Column("domain_pack_version", sa.String(length=32), nullable=False, server_default=BACKFILL["domain_pack_version"]))
        batch.add_column(sa.Column("topic_id", sa.String(length=64), nullable=False, server_default=BACKFILL["topic_id"]))
        batch.add_column(sa.Column("route", sa.String(length=24), nullable=False, server_default=BACKFILL["route"]))
        batch.add_column(sa.Column("route_reason", sa.Text(), nullable=False, server_default=BACKFILL["route_reason"]))
        batch.add_column(sa.Column("referral", sa.String(length=500), nullable=True))
        batch.add_column(sa.Column("self_help", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("intake_answers", sa.JSON(), nullable=True))
        batch.create_index("ix_cases_brand_id", ["brand_id"])
        batch.create_index("ix_cases_domain_pack_id", ["domain_pack_id"])
        batch.create_index("ix_cases_route", ["route"])
    # Defaults were only needed to back-fill existing rows; new rows always
    # get explicit values from the active domain pack.
    with op.batch_alter_table("cases") as batch:
        for column in BACKFILL:
            batch.alter_column(column, server_default=None)


def downgrade() -> None:
    with op.batch_alter_table("cases") as batch:
        batch.drop_index("ix_cases_route")
        batch.drop_index("ix_cases_domain_pack_id")
        batch.drop_index("ix_cases_brand_id")
        for column in ("intake_answers", "self_help", "referral", *BACKFILL):
            batch.drop_column(column)
