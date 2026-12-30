"""Store the answer per section next to the composed final answer.

Reviews from before the enforced answer contract keep ``NULL``; the API
returns an empty list for them and still shows ``final_answer``.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("expert_reviews") as batch:
        batch.add_column(sa.Column("answer_sections", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("expert_reviews") as batch:
        batch.drop_column("answer_sections")
