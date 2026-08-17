"""partners.contact_email / contact_phone — a public way to reach the organizer

Members had no way to ask an organizer a question about an event (ADR-084); the only addresses
on file were the team members' account emails, which are private.

Revision ID: c3d4e5f6a7bb
Revises: b2c3d4e5f6aa
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "c3d4e5f6a7bb"
down_revision: str | None = "b2c3d4e5f6aa"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("partners", sa.Column("contact_email", sa.String(), nullable=True))
    op.add_column("partners", sa.Column("contact_phone", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("partners", "contact_phone")
    op.drop_column("partners", "contact_email")
