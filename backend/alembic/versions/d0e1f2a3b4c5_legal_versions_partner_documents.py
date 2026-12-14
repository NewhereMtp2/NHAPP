"""legal_versions_partner_documents: versioned CGU/CGV, acceptances, partner PDFs (ADR-103)

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
"""

import sqlalchemy as sa

from alembic import op

revision = "d0e1f2a3b4c5"
down_revision = "c9d0e1f2a3b4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "legal_documents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("kind", sa.String(), nullable=False, index=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("url", sa.String(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("requires_reacceptance", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("published_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column(
            "published_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("kind", "version"),
    )
    op.create_table(
        "legal_acceptances",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "document_id",
            sa.Uuid(),
            sa.ForeignKey("legal_documents.id"),
            nullable=False,
            index=True,
        ),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True, index=True),
        sa.Column("email", sa.String(), nullable=True, index=True),
        sa.Column("context", sa.String(), nullable=False),
        sa.Column(
            "accepted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_table(
        "partner_documents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("partner_id", sa.Uuid(), sa.ForeignKey("partners.id"), nullable=False, index=True),
        sa.Column("event_id", sa.Uuid(), sa.ForeignKey("events.id"), nullable=True, index=True),
        sa.Column("offer_id", sa.Uuid(), sa.ForeignKey("offers.id"), nullable=True, index=True),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("url", sa.String(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    # Seed the versions in force today (the corporate site's pages), so every later version has a
    # predecessor and the footer links read from here.
    op.execute(
        """
        INSERT INTO legal_documents (id, kind, version, title, url, requires_reacceptance)
        VALUES
          (gen_random_uuid(), 'cgu', 1, 'Conditions générales d''utilisation',
           'https://www.newhere.fr/cgv.html', false),
          (gen_random_uuid(), 'cgv', 1, 'Conditions générales de vente',
           'https://www.newhere.fr/cgv.html', false)
        """
    )


def downgrade() -> None:
    op.drop_table("partner_documents")
    op.drop_table("legal_acceptances")
    op.drop_table("legal_documents")
