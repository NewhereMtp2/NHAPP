"""Event recommendations (ADR-028).

Ranking = embeddings + Qdrant retrieval + a reranker stub; the LLM only explains. Never
the sole matching engine. Cold-start (no signals) falls back to popular events in the city.
Results are always city-scoped and published-only.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.models.category import Category, UserCategoryPreference
from app.models.event import Event, EventOccurrence
from app.models.registration import EventRegistration
from app.models.user import UserProfile
from app.providers.embeddings import get_embedding_provider
from app.providers.vectors import EVENTS_COLLECTION, VectorIndex

_PREF_REASON = {
    "fr": "Recommandé d'après vos centres d'intérêt : {cats}.",
    "en": "Recommended based on your interests: {cats}.",
    "es": "Recomendado según tus intereses: {cats}.",
}
_COLD_REASON = {
    "fr": "Populaire dans votre ville.",
    "en": "Popular in your city.",
    "es": "Popular en tu ciudad.",
}


def _user_signals(db: Session, user_id: uuid.UUID) -> tuple[list[str], list[str]]:
    slugs = list(
        db.execute(
            select(Category.slug)
            .join(UserCategoryPreference, UserCategoryPreference.category_id == Category.id)
            .where(UserCategoryPreference.user_id == user_id)
        ).scalars()
    )
    profile = db.get(UserProfile, user_id)
    interests = list(profile.interests or []) if profile else []
    return slugs, interests


def _explain(locale: str, slugs: list[str]) -> str:
    template = _PREF_REASON.get(locale, _PREF_REASON["fr"])
    return template.format(cats=", ".join(slugs) if slugs else "")


def _popular_events(db: Session, current_user: CurrentUser, limit: int) -> list[dict]:
    """Cold-start: most-registered published events in the user's city."""
    reg_count = func.count(EventRegistration.id)
    stmt = (
        select(Event.id, reg_count)
        .where(Event.status == "published", Event.city_id == current_user.city_id)
        .join(EventOccurrence, EventOccurrence.event_id == Event.id)
        .join(
            EventRegistration,
            EventRegistration.occurrence_id == EventOccurrence.id,
            isouter=True,
        )
        .group_by(Event.id)
        .order_by(reg_count.desc(), Event.created_at.desc())
        .limit(limit)
    )
    reason = _COLD_REASON.get(current_user.locale, _COLD_REASON["fr"])
    return [{"event_id": eid, "score": 0.0, "reason": reason} for eid, _ in db.execute(stmt).all()]


def recommend(
    db: Session, index: VectorIndex, current_user: CurrentUser, limit: int = 10
) -> list[dict]:
    slugs, interests = _user_signals(db, current_user.id)
    if not slugs and not interests:
        return _popular_events(db, current_user, limit)

    query_text = " ".join(slugs + interests)
    vector = get_embedding_provider().embed(query_text)
    hits = index.search(EVENTS_COLLECTION, vector, city_id=current_user.city_id, limit=limit * 2)
    # Reranker stub (BGE-reranker = identity): keep retrieval order. Real rerank = TODO.
    items: list[dict] = []
    for hit in hits:
        event_id = uuid.UUID(hit.payload["event_id"])
        event = db.get(Event, event_id)
        if event is None or event.status != "published":
            continue  # never recommend unpublished (ADR / acceptance)
        items.append(
            {
                "event_id": event_id,
                "score": round(float(hit.score), 4),
                "reason": _explain(current_user.locale, slugs),
            }
        )
        if len(items) >= limit:
            break
    if not items:
        return _popular_events(db, current_user, limit)
    return items
