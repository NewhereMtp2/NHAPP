"""Partner lifecycle (suspend / archive), type and badge, readable partner code, invitation
reminders, audit before/after (SPEC admin-partenaires lot 1, ADR-111).

Revision ID: a9b0c1d2e3f4
Revises: f8a9b0c1d2e3
"""

import re
import secrets
import unicodedata

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "a9b0c1d2e3f4"
down_revision = "f8a9b0c1d2e3"
branch_labels = None
depends_on = None

_DIGITS = "23456789"
_PAD = "ABCDEFGHJKLMNPQRSTUVWXYZ"


def _code(name: str, used: set[str]) -> str:
    # Frozen copy of app.services.partner_code.candidate: migrations do not import app code.
    letters = re.sub(
        r"[^A-Za-z]", "", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    ).upper()[:8]
    while len(letters) < 4:
        letters += secrets.choice(_PAD)
    for attempt in range(200):
        base = letters if attempt < 20 else letters[:4] + secrets.choice(_PAD)
        code = base + "".join(secrets.choice(_DIGITS) for _ in range(2))
        if code not in used:
            used.add(code)
            return code
    raise RuntimeError(f"no unique code for {name!r}")


def upgrade() -> None:
    op.add_column(
        "partners",
        sa.Column("type", sa.String(), nullable=False, server_default="partenaire"),
    )
    op.add_column("partners", sa.Column("verified_at", sa.DateTime(timezone=True)))
    op.add_column(
        "partners", sa.Column(
            "verified_by",
            sa.Uuid(),
            sa.ForeignKey("users.id", name="fk_partners_verified_by"),
            nullable=True,
        ),
    )
    op.add_column("partners", sa.Column("suspended_at", sa.DateTime(timezone=True)))
    op.add_column("partners", sa.Column("archived_at", sa.DateTime(timezone=True)))
    # The old hidden "deleted" state is the new "archived" one.
    op.execute(
        "UPDATE partners SET status = 'archived', archived_at = COALESCE(updated_at, now()) "
        "WHERE status = 'deleted'"
    )

    # Readable codes replace the random hex ones (old links stop working: decided 2026-12-24).
    bind = op.get_bind()
    used: set[str] = set()
    for pid, name in bind.execute(sa.text("SELECT id, name FROM partners ORDER BY created_at")):
        bind.execute(
            sa.text("UPDATE partners SET ref_code = :c WHERE id = :i"),
            {"c": _code(name or "", used), "i": pid},
        )

    op.add_column("partner_invitations", sa.Column("reminded_at", sa.DateTime(timezone=True)))
    op.add_column("partner_invitations", sa.Column("cancelled_at", sa.DateTime(timezone=True)))

    op.add_column(
        "admin_audit_logs",
        sa.Column("partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=True),
    )
    op.add_column("admin_audit_logs", sa.Column("before", postgresql.JSONB(), nullable=True))
    op.add_column("admin_audit_logs", sa.Column("after", postgresql.JSONB(), nullable=True))
    op.create_index("ix_admin_audit_logs_partner_id", "admin_audit_logs", ["partner_id"])


def downgrade() -> None:
    op.drop_index("ix_admin_audit_logs_partner_id", table_name="admin_audit_logs")
    for col in ("after", "before", "partner_id"):
        op.drop_column("admin_audit_logs", col)
    for col in ("cancelled_at", "reminded_at"):
        op.drop_column("partner_invitations", col)
    op.execute("UPDATE partners SET status = 'deleted' WHERE status = 'archived'")
    op.execute("UPDATE partners SET status = 'active' WHERE status = 'suspended'")
    for col in ("archived_at", "suspended_at", "verified_by", "verified_at", "type"):
        op.drop_column("partners", col)
