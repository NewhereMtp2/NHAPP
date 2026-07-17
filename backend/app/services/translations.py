"""Derived content translations (ADR-022): generate/regenerate the non-source-locale
versions of an entity's fields via the LLM seam, idempotently.

Shared by ingestion (approve → create) and the event lifecycle (create/edit). Source content
edits MUST invalidate and regenerate the affected translations — we do delete-then-reinsert so
the call is replayable on repeated edits without violating the (entity_type, entity_id, field,
locale) unique constraint.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.translation import ContentTranslation
from app.providers.llm import get_llm_provider

logger = get_logger("app.translations")

TARGET_LOCALES = ("fr", "en", "es")


def localized_fields(
    db: Session,
    entity_type: str,
    entity_id: uuid.UUID,
    fields: dict[str, str | None],
    source_locale: str,
    locale: str | None,
) -> dict[str, str | None]:
    """Return `fields` rendered in `locale`, falling back to the source text when no translation
    exists or `locale` is the source/None (ADR-022). The source text is passed in so callers don't
    re-read the row."""
    if not locale or locale == source_locale:
        return dict(fields)
    translated = dict(
        db.execute(
            select(ContentTranslation.field, ContentTranslation.text).where(
                ContentTranslation.entity_type == entity_type,
                ContentTranslation.entity_id == entity_id,
                ContentTranslation.locale == locale,
                ContentTranslation.status == "done",
                ContentTranslation.field.in_(list(fields)),
            )
        )
        .tuples()
        .all()
    )
    return {field: translated.get(field, source) for field, source in fields.items()}


def regenerate_translations(
    db: Session,
    entity_type: str,
    entity_id: uuid.UUID,
    fields: dict[str, str],
    source_locale: str,
) -> None:
    """(Re)generate translations for `fields` into every target locale != source_locale.

    Idempotent: existing rows for these fields/locales are dropped first, then re-inserted from
    the current source text. Empty/blank source fields are skipped (and their stale rows removed).
    """
    llm = get_llm_provider()
    now = datetime.now(UTC)
    for field, text in fields.items():
        # Human-edited translations (source='human') are curated overrides and must survive a
        # source edit / re-run — only the machine-generated rows are dropped and rebuilt.
        human_locales = set(
            db.execute(
                select(ContentTranslation.locale).where(
                    ContentTranslation.entity_type == entity_type,
                    ContentTranslation.entity_id == entity_id,
                    ContentTranslation.field == field,
                    ContentTranslation.source == "human",
                )
            ).scalars()
        )
        db.execute(
            delete(ContentTranslation).where(
                ContentTranslation.entity_type == entity_type,
                ContentTranslation.entity_id == entity_id,
                ContentTranslation.field == field,
                ContentTranslation.locale != source_locale,
                ContentTranslation.source != "human",
            )
        )
        if not text:
            continue
        for locale in TARGET_LOCALES:
            if locale == source_locale or locale in human_locales:
                continue
            db.add(
                ContentTranslation(
                    entity_type=entity_type,
                    entity_id=entity_id,
                    field=field,
                    locale=locale,
                    text=llm.translate(text, locale),
                    source="llm",
                    model=llm.model,
                    status="done",
                    source_updated_at=now,
                )
            )
    db.flush()
    logger.info(
        "translations_regenerated",
        extra={
            "extra_fields": {
                "entity_type": entity_type,
                "entity_id": str(entity_id),
                "fields": sorted(fields),
            }
        },
    )


def get_entity_translations(
    db: Session, entity_type: str, entity_id: uuid.UUID, fields: list[str]
) -> list[ContentTranslation]:
    """All stored translation rows for the given fields, for a manual-editing UI (ADR-022)."""
    return list(
        db.execute(
            select(ContentTranslation)
            .where(
                ContentTranslation.entity_type == entity_type,
                ContentTranslation.entity_id == entity_id,
                ContentTranslation.field.in_(fields),
            )
            .order_by(ContentTranslation.locale, ContentTranslation.field)
        ).scalars()
    )


def set_human_translation(
    db: Session,
    entity_type: str,
    entity_id: uuid.UUID,
    field: str,
    locale: str,
    text: str,
) -> ContentTranslation:
    """Upsert a curated (human) translation override for one field/locale (ADR-022).

    Marked source='human' so a later source edit / LLM re-run won't overwrite it.
    """
    if locale not in TARGET_LOCALES:
        raise ValueError(f"unsupported locale {locale}")
    row = db.execute(
        select(ContentTranslation).where(
            ContentTranslation.entity_type == entity_type,
            ContentTranslation.entity_id == entity_id,
            ContentTranslation.field == field,
            ContentTranslation.locale == locale,
        )
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if row is None:
        row = ContentTranslation(
            entity_type=entity_type,
            entity_id=entity_id,
            field=field,
            locale=locale,
        )
        db.add(row)
    row.text = text
    row.source = "human"
    row.model = None
    row.status = "done"
    row.source_updated_at = now
    db.flush()
    logger.info(
        "translation_edited",
        extra={
            "extra_fields": {
                "entity_type": entity_type,
                "entity_id": str(entity_id),
                "field": field,
                "locale": locale,
            }
        },
    )
    return row
