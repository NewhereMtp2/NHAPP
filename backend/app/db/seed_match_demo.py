"""Demo seeder for the matching UX (ADR-024) — re-runnable, for *manual/visual* exploration only.

Populates a self-contained past occurrence where `yy@yy.com` attended and opted into matching,
alongside a handful of other matchable attendees, so you can SEE both screens with that account:

  • the matching screen     → /app/match/<occurrence_id>  (lists opt-in attendees, declare intents)
  • the connections screen  → /app/connections            (reciprocal matches + revealed contacts)

Some attendees are already reciprocally matched with yy (so connections shows revealed coordinates);
others are left un-matched (so the matching screen has people to declare toward). Idempotent: run it
again any time. NOT wired into the main `seed` — it's a throwaway demo aid.

    make seed-match-demo            # or: cd backend && .venv/bin/python -m app.db.seed_match_demo
    TARGET_EMAIL=other@x.io make seed-match-demo
"""

from __future__ import annotations

import os
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.city import City
from app.models.event import Event, EventOccurrence
from app.models.participant import EventParticipant
from app.models.user import User, UserProfile
from app.services.matching import create_intent_for_participant
from app.services.occurrences import new_checkin_code

_EVENT_SLUG = "demo-matching-soiree"


def _demo_user(
    db: Session,
    city: City,
    email: str,
    name: str,
    *,
    phone: str | None = None,
    whatsapp: str | None = None,
    telegram: str | None = None,
    instagram: str | None = None,
) -> User:
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(auth_user_id=uuid.uuid4(), email=email, display_name=name, locale="fr")
        db.add(user)
        db.flush()
    user.display_name = name
    user.city_id = city.id
    user.status = "active"
    # Contact channels revealed to a match (ADR-024), gated by social_visibility below.
    user.phone, user.whatsapp, user.telegram, user.instagram = phone, whatsapp, telegram, instagram
    profile = db.get(UserProfile, user.id)
    if profile is None:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
    profile.social_visibility = "matches_only"  # reveal handles to matches
    db.flush()
    return user


def _attendee(db: Session, occurrence_id: uuid.UUID, user: User) -> EventParticipant:
    """Get-or-create the user as an attended, matchable participant of the occurrence."""
    p = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occurrence_id,
            EventParticipant.user_id == user.id,
        )
    ).scalar_one_or_none()
    if p is None:
        p = EventParticipant(
            occurrence_id=occurrence_id, user_id=user.id, display_name=user.display_name
        )
        db.add(p)
        db.flush()
    p.display_name = user.display_name
    p.access = "free"
    p.status = "registered"
    p.is_matchable = True
    p.attendance_status = "attended"
    p.checked_in_at = datetime.now(UTC)
    p.checkin_method = "manual"
    db.flush()
    return p


def _reciprocal_match(
    db: Session,
    other_p: EventParticipant,
    me_p: EventParticipant,
    other_type: str,
    my_type: str,
) -> None:
    """Make a reciprocal match between two participants by recording both intents (idempotent)."""
    create_intent_for_participant(db, other_p, me_p.id, other_type)  # other → me
    create_intent_for_participant(db, me_p, other_p.id, my_type)  # me → other ⇒ match


def seed_match_demo(db: Session, target_email: str) -> dict:
    city = db.execute(select(City).where(City.slug == "montpellier")).scalar_one_or_none()
    if city is None:
        raise SystemExit("City 'montpellier' not found — run `make seed` first.")
    me = db.execute(select(User).where(User.email == target_email)).scalar_one_or_none()
    if me is None:
        raise SystemExit(
            f"User {target_email!r} not found. Log in once (GoTrue → /auth/sync) to create it, "
            "or pass TARGET_EMAIL=<an existing user>."
        )

    now = datetime.now(UTC)
    event = db.execute(select(Event).where(Event.slug == _EVENT_SLUG)).scalar_one_or_none()
    if event is None:
        event = Event(
            city_id=city.id,
            title="Soirée démo — Rencontres",
            slug=_EVENT_SLUG,
            description="Occurrence de démonstration pour visualiser l'écran de matching.",
            languages=["fr"],
            venue_name="Montpellier",
            is_free=True,
            recurrence_type="none",
            status="published",
            source_type="manual",
            published_at=now,
        )
        db.add(event)
        db.flush()
    occ = (
        db.execute(select(EventOccurrence).where(EventOccurrence.event_id == event.id))
        .scalars()
        .first()
    )
    if occ is None:
        occ = EventOccurrence(
            event_id=event.id,
            start_at=now - timedelta(days=2),  # past: the event is over → matching makes sense
            capacity=50,
            checkin_code=new_checkin_code(),
            status="scheduled",
        )
        db.add(occ)
        db.flush()

    me_p = _attendee(db, occ.id, me)

    # Already-matched co-attendees (with contact handles) → show up in /app/connections.
    alice = _demo_user(
        db,
        city,
        "demo-alice@newhere.io",
        "Alice Martin",
        phone="+33611111111",
        instagram="@alice.mtp",
    )
    bob = _demo_user(
        db, city, "demo-bob@newhere.io", "Bob Dupont", whatsapp="+33622222222", telegram="@bobd"
    )
    chloe = _demo_user(db, city, "demo-chloe@newhere.io", "Chloé Bernard", instagram="@chloe.b")
    _reciprocal_match(db, _attendee(db, occ.id, alice), me_p, "friend", "friend")
    _reciprocal_match(db, _attendee(db, occ.id, bob), me_p, "pro", "pro")
    _reciprocal_match(db, _attendee(db, occ.id, chloe), me_p, "friend", "romantic")

    # Un-matched co-attendees → appear on the matching screen as people yy can still declare toward.
    for email, name, ig in [
        ("demo-david@newhere.io", "David Leroy", "@david.l"),
        ("demo-emma@newhere.io", "Emma Petit", "@emma.p"),
    ]:
        _attendee(db, occ.id, _demo_user(db, city, email, name, instagram=ig))

    db.commit()
    return {"occurrence_id": str(occ.id), "target": target_email}


def main() -> None:
    target = os.environ.get("TARGET_EMAIL", "yy@yy.com")
    db = SessionLocal()
    try:
        result = seed_match_demo(db, target)
    finally:
        db.close()
    base = get_settings().app_url
    print(f"✅ Demo matching seeded for {result['target']}")
    print(f"   Écran matching     : {base}/app/match/{result['occurrence_id']}")
    print(f"   Écran connexions   : {base}/app/connections")
    print("   (Alice=ami/ami, Bob=pro/pro, Chloé=ami/romantique ; David & Emma non matchés)")


if __name__ == "__main__":
    main()
