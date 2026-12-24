"""Event recommendations (ADR-028).

Ranking = embeddings + Qdrant retrieval + a reranker stub; the LLM only explains. Never
the sole matching engine. Cold-start (no signals) falls back to popular events in the city.
Results are always city-scoped and published-only.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.category import Category, UserCategoryPreference
from app.models.event import Event, EventOccurrence
from app.models.notification import Notification, NotificationPreference
from app.models.participant import EventParticipant
from app.models.user import User, UserProfile
from app.providers.embeddings import get_embedding_provider
from app.providers.reranker import get_reranker_provider
from app.providers.vectors import EVENTS_COLLECTION, VectorIndex
from app.services.partner_visibility import partner_shown

logger = get_logger("app.recommendations")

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
    if profile:  # the arrival referential is a ranking signal too (ADR-091)
        interests += [_NEED_TERMS.get(n, n) for n in profile.priority_needs or []]
        interests += list(profile.situations or [])
        # « Autre » precisions are the member's own words — the best signal there is (ADR-101).
        interests += [t for t in (profile.situation_other, profile.priority_needs_other) if t]
    return slugs, interests


_NEED_TERMS = {
    "housing": "logement",
    "paperwork": "démarches administratives",
    "health": "santé",
    "mobility": "mobilité transport",
    "employment": "emploi",
    "social": "rencontres lien social",
}
_MONTHS = {
    "fr": ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
           "septembre", "octobre", "novembre", "décembre"),
    "en": ("January", "February", "March", "April", "May", "June", "July", "August",
           "September", "October", "November", "December"),
    "es": ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
           "septiembre", "octubre", "noviembre", "diciembre"),
}  # fmt: skip
_ARRIVAL_REASON = {
    "not_arrived": {
        "fr": "Parce que vous arrivez en {month}.",
        "en": "Because you are arriving in {month}.",
        "es": "Porque llegas en {month}.",
    },
    "recent": {
        "fr": "Parce que vous êtes arrivé·e en {month}.",
        "en": "Because you arrived in {month}.",
        "es": "Porque llegaste en {month}.",
    },
}


def profile_reason(db: Session, user_id: uuid.UUID, locale: str) -> str | None:
    """« Parce que vous arrivez en janvier » — the plan d'installation reason (ADR-091). Only for
    members not yet settled (arrived < 3 months, or still to come)."""
    from app.services.onboarding import arrival_status

    profile = db.get(UserProfile, user_id)
    status = arrival_status(profile.arrival_month) if profile else None
    if profile is None or profile.arrival_month is None or status not in _ARRIVAL_REASON:
        return None
    lang = locale if locale in _MONTHS else "fr"
    month = _MONTHS[lang][profile.arrival_month.month - 1]
    return _ARRIVAL_REASON[status][lang].format(month=month)


def _explain(locale: str, slugs: list[str]) -> str:
    template = _PREF_REASON.get(locale, _PREF_REASON["fr"])
    return template.format(cats=", ".join(slugs) if slugs else "")


def _has_upcoming_occurrence():
    """Correlated EXISTS: the event still has a scheduled date ahead of now.

    Every recommendation path goes through this. Recommending an event nobody can attend any
    more is worse than recommending nothing: it fills Discover with dead cards (ADR-078)."""
    return (
        select(EventOccurrence.id)
        .where(
            EventOccurrence.event_id == Event.id,
            EventOccurrence.start_at >= datetime.now(UTC),
            EventOccurrence.status == "scheduled",
        )
        .correlate(Event)
        .exists()
    )


def _popular_events(db: Session, current_user: CurrentUser, limit: int) -> list[dict]:
    """Cold-start: most-attended (registered) published, still-upcoming events in the city."""
    reg_count = func.count(EventParticipant.id)
    stmt = (
        select(Event.id, reg_count)
        .where(
            Event.status == "published",
            partner_shown(Event.partner_id),
            Event.city_id == current_user.city_id,
            _has_upcoming_occurrence(),
        )
        .join(EventOccurrence, EventOccurrence.event_id == Event.id)
        .join(
            EventParticipant,
            EventParticipant.occurrence_id == EventOccurrence.id,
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

    # Qdrant is a derived index and lags reality (ADR-006): an indexed event may since have been
    # unpublished, or simply run out of dates. Both are re-checked against Postgres here.
    hit_ids = [uuid.UUID(h.payload["event_id"]) for h in hits]
    eligible = set(
        db.execute(
            select(Event.id).where(
                Event.id.in_(hit_ids),
                Event.status == "published",
                partner_shown(Event.partner_id),
                _has_upcoming_occurrence(),
            )
        ).scalars()
    )

    candidates: list[tuple] = []
    for hit, event_id in zip(hits, hit_ids, strict=True):
        if event_id not in eligible:
            continue  # never recommend unpublished or finished events (ADR-078)
        event = db.get(Event, event_id)
        if event is None:
            continue
        candidates.append((hit, event))
    if not candidates:
        return _popular_events(db, current_user, limit)

    # Cross-encoder rerank against the query (BGE-reranker; stub = identity, ADR-028/052).
    order = get_reranker_provider().rerank(query_text, [_rerank_text(e) for _, e in candidates])
    arrival = profile_reason(db, current_user.id, current_user.locale)
    ranked = [candidates[i] for i in order][:limit]
    return [
        {
            "event_id": event.id,
            "score": round(float(hit.score), 4),
            "reason": arrival or _explain(current_user.locale, slugs),
        }
        for hit, event in ranked
    ]


def _rerank_text(event: Event) -> str:
    """Document text shown to the cross-encoder for a candidate event."""
    return " ".join(filter(None, [event.title, event.description or ""])).strip()


def send_weekly_recommendations(db: Session, index: VectorIndex) -> dict:
    """Weekly digest (ADR-051): email each eligible user their top recommended event, reusing the
    recommendation engine and `notify_recommendation`. Anti-spam: skip a user who already received
    an `event_recommendation` within `recommendation_min_interval_days`. Pinged by a weekly cron."""
    from app.services.notifications import notify_recommendation

    settings = get_settings()
    cutoff = datetime.now(UTC) - timedelta(days=settings.recommendation_min_interval_days)

    # Eligible: active, has a city, and email opt-in (default true when no preference row yet).
    users = list(
        db.execute(
            select(User)
            .join(
                NotificationPreference,
                NotificationPreference.user_id == User.id,
                isouter=True,
            )
            .where(
                User.status == "active",
                User.city_id.isnot(None),
                # opted in if email_enabled is true, or no preference row yet (default true)
                or_(
                    NotificationPreference.email_enabled.is_(True),
                    NotificationPreference.user_id.is_(None),
                ),
            )
        ).scalars()
    )

    sent = 0
    for u in users:
        recent = db.execute(
            select(Notification.id).where(
                Notification.user_id == u.id,
                Notification.type == "event_recommendation",
                Notification.created_at > cutoff,
            )
        ).first()
        if recent is not None:
            continue  # already digested recently
        cu = CurrentUser(
            id=u.id,
            auth_user_id=u.auth_user_id,
            email=u.email,
            display_name=u.display_name,
            city_id=u.city_id,
            locale=u.locale,
        )
        items = recommend(db, index, cu, limit=1)
        if not items:
            continue
        event = db.get(Event, items[0]["event_id"])
        if event is None:
            continue
        notify_recommendation(db, u, event.title, event_id=event.id)
        sent += 1

    logger.info(
        "weekly_recommendations_sent",
        extra={"extra_fields": {"users": len(users), "sent": sent}},
    )
    return {"users": len(users), "sent": sent}


# ---- Services & produits (offers) in Discover (ADR-090) --------------------------------------

_OFFER_PREF_REASON = {
    "fr": "Correspond à vos centres d'intérêt.",
    "en": "Matches your interests.",
    "es": "Coincide con tus intereses.",
}
_OFFER_COLD_REASON = {
    "fr": "Sélectionné pour les nouveaux arrivants.",
    "en": "Picked for newcomers.",
    "es": "Seleccionado para recién llegados.",
}
# Offers are few (tens, one city) and change rarely: they are scored in-process against the
# member's signals instead of through a Qdrant collection. If the catalogue grows past this cap,
# index offers in Qdrant like events (ADR-006) — this is the place to change.
_OFFER_CANDIDATE_CAP = 100


def _offer_text(offer) -> str:
    return " ".join(filter(None, [offer.title, offer.description or "", offer.gift_text or ""]))


def recommend_offers(db: Session, current_user: CurrentUser, limit: int = 6) -> list[dict]:
    """Services & produits matched to the member (ADR-090). Same signals and same rule as events
    (ADR-028): embeddings + reranker rank, nothing is LLM-picked. Candidates are the member's
    catalogue (published, in-window, own city — `list_offers`), so nothing hidden can leak.
    Cold start (no signals): featured first, then newest."""
    from app.services.offers import list_offers

    offers = list_offers(db, current_user, limit=_OFFER_CANDIDATE_CAP)
    slugs, interests = _user_signals(db, current_user.id)
    if not offers:
        return []
    if not slugs and not interests:
        reason = _OFFER_COLD_REASON.get(current_user.locale, _OFFER_COLD_REASON["fr"])
        ranked = sorted(offers, key=lambda o: (not o.is_featured, -o.created_at.timestamp()))
        return [{"offer": o, "score": 0.0, "reason": reason} for o in ranked[:limit]]

    query_text = " ".join(slugs + interests)
    provider = get_embedding_provider()
    qv = provider.embed(query_text)
    scored = []
    for offer in offers:
        ov = provider.embed(_offer_text(offer))
        scored.append((sum(a * b for a, b in zip(qv, ov, strict=False)), offer))
    scored.sort(key=lambda t: (-t[0], not t[1].is_featured))
    head = scored[: limit * 2]
    order = get_reranker_provider().rerank(query_text, [_offer_text(o) for _, o in head])
    reason = profile_reason(db, current_user.id, current_user.locale) or _OFFER_PREF_REASON.get(
        current_user.locale, _OFFER_PREF_REASON["fr"]
    )
    return [
        {"offer": head[i][1], "score": round(float(head[i][0]), 4), "reason": reason}
        for i in order[:limit]
    ]
