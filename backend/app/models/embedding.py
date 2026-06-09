"""Embedding jobs + indexed entities. Qdrant is a derived, rebuildable index (ADR-006)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, uuid_pk


class EmbeddingJob(Base):
    __tablename__ = "embedding_jobs"

    id: Mapped[uuid.UUID] = uuid_pk()
    entity_type: Mapped[str] = mapped_column(String, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(index=True)
    status: Mapped[str] = mapped_column(String, default="pending")
    embedding_model: Mapped[str] = mapped_column(String)
    qdrant_collection: Mapped[str] = mapped_column(String)
    qdrant_point_id: Mapped[str | None] = mapped_column(String, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class IndexedEntity(Base):
    __tablename__ = "indexed_entities"

    id: Mapped[uuid.UUID] = uuid_pk()
    entity_type: Mapped[str] = mapped_column(String, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(index=True)
    embedding_model: Mapped[str] = mapped_column(String)
    qdrant_collection: Mapped[str] = mapped_column(String)
    qdrant_point_id: Mapped[str] = mapped_column(String)
    last_embedded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    source_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
