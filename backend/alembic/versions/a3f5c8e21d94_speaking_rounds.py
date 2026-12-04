"""Zestawy „Mów na głos”: wyniki samooceny do punktów i odznaki

Nowa tabela, nic istniejącego się nie zmienia.

Revision ID: a3f5c8e21d94
Revises: 5e1f0a9c2d7b
Create Date: 2026-12-04 22:10:00
"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a3f5c8e21d94"
down_revision: str | None = "5e1f0a9c2d7b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "speaking_rounds",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("good", sa.Integer(), nullable=False),
        sa.Column("almost", sa.Integer(), nullable=False),
        sa.Column("bad", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_speaking_rounds_user_id"), "speaking_rounds", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_speaking_rounds_user_id"), table_name="speaking_rounds")
    op.drop_table("speaking_rounds")
