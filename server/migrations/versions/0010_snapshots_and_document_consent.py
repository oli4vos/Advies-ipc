"""Snapshot the answer template and intake, and record consent per document.

- Running cases keep their answer template and intake labels when the domain
  pack changes. Existing cases keep ``NULL`` and still follow the current pack.
- The original intake answers are stored with the original input.
- Existing documents were uploaded without the question whether a specialist
  may read them, so they start as not shared.
- Whether the customer chose the topic is stored, so a derived topic is derived
  again from the confirmed text. Existing cases count as derived.
- A match score only exists in demo environments.
- Until now a confirmation did not cover title, question and AI answer. A case
  that is confirmed but not published must therefore be confirmed again.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("cases") as batch:
        batch.add_column(sa.Column("answer_template", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("intake_snapshot", sa.JSON(), nullable=True))
        batch.add_column(sa.Column("topic_chosen", sa.Boolean(), nullable=False, server_default=sa.false()))
    with op.batch_alter_table("raw_case_inputs") as batch:
        batch.add_column(sa.Column("intake_answers", sa.JSON(), nullable=True))
    with op.batch_alter_table("case_attachments") as batch:
        batch.add_column(
            sa.Column("shared_with_expert", sa.Boolean(), nullable=False, server_default=sa.false())
        )
    # The defaults only fill existing rows; new rows get an explicit value.
    with op.batch_alter_table("cases") as batch:
        batch.alter_column("topic_chosen", server_default=None)
    with op.batch_alter_table("case_attachments") as batch:
        batch.alter_column("shared_with_expert", server_default=None)
    with op.batch_alter_table("expert_claims") as batch:
        batch.alter_column("match_score", existing_type=sa.Integer(), nullable=True)
    unpublished = "case_id IN (SELECT id FROM cases WHERE status = 'PENDING_REVIEW')"
    op.execute(f"UPDATE case_summaries SET confirmed_at = NULL WHERE {unpublished}")
    op.execute(f"UPDATE structured_facts SET customer_confirmation = 'PENDING' WHERE {unpublished}")


def downgrade() -> None:
    op.execute("UPDATE expert_claims SET match_score = 0 WHERE match_score IS NULL")
    with op.batch_alter_table("expert_claims") as batch:
        batch.alter_column("match_score", existing_type=sa.Integer(), nullable=False)
    with op.batch_alter_table("case_attachments") as batch:
        batch.drop_column("shared_with_expert")
    with op.batch_alter_table("raw_case_inputs") as batch:
        batch.drop_column("intake_answers")
    with op.batch_alter_table("cases") as batch:
        batch.drop_column("topic_chosen")
        batch.drop_column("intake_snapshot")
        batch.drop_column("answer_template")
