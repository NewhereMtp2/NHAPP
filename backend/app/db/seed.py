"""Idempotent seed helpers for local/dev (ADR-019 taxonomy + dev fixtures).

Everything here is safe to run repeatedly (upsert by natural key). auth_user_id is
derived deterministically from the email (uuid5) so dev JWTs stay stable across reseeds.
Run with: `python -m app.db.seed`.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.city import City
from app.models.event import Event, EventCategory, EventOccurrence
from app.models.notification import MessageTemplate
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.source import Source
from app.models.user import User, UserProfile, UserRole
from app.services.occurrences import generate_occurrence_starts, new_checkin_code

_AUTH_NS = uuid.UUID("00000000-0000-0000-0000-00000000d3f0")  # stable dev namespace


def _auth_id(email: str) -> uuid.UUID:
    return uuid.uuid5(_AUTH_NS, email)


# Controlled taxonomy — stable slugs shared by events and user prefs.
CATEGORY_SEED: list[tuple[str, str]] = [
    ("concert", "Concert"),
    ("networking", "Networking"),
    ("sport", "Sport"),
    ("outdoor", "Plein air"),
    ("walks", "Balades"),
    ("hikes", "Randonnées"),
    ("food", "Food & drink"),
    ("art", "Art & culture"),
    ("tech", "Tech"),
    ("lgbt", "LGBTQ+"),
    ("family", "Famille"),
    ("nightlife", "Nightlife"),
]


def seed_categories(db: Session) -> list[Category]:
    """Insert any missing categories; return the full active set in display order."""
    existing = {c.slug: c for c in db.execute(select(Category)).scalars()}
    for order, (slug, label) in enumerate(CATEGORY_SEED):
        cat = existing.get(slug)
        if cat is None:
            db.add(Category(slug=slug, label=label, sort_order=order, is_active=True))
        else:
            cat.label = label
            cat.sort_order = order
    db.flush()
    return list(db.execute(select(Category).order_by(Category.sort_order)).scalars())


def seed_city(db: Session) -> City:
    city = db.execute(select(City).where(City.slug == "montpellier")).scalar_one_or_none()
    if city is None:
        city = City(
            slug="montpellier",
            name="Montpellier",
            country_code="FR",
            timezone="Europe/Paris",
            latitude=43.6109,
            longitude=3.8772,
            is_active=True,
        )
        db.add(city)
        db.flush()
    return city


def _upsert_user(
    db: Session, email: str, display_name: str, city_id: uuid.UUID | None, locale: str = "fr"
) -> User:
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(
            auth_user_id=_auth_id(email),
            email=email,
            display_name=display_name,
            city_id=city_id,
            locale=locale,
            status="active",
        )
        db.add(user)
        db.flush()
        db.add(UserProfile(user_id=user.id))
        db.flush()
    return user


def _ensure_role(db: Session, user: User, role: str, city_id: uuid.UUID | None) -> None:
    exists = db.execute(
        select(UserRole).where(
            UserRole.user_id == user.id, UserRole.role == role, UserRole.city_id == city_id
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(UserRole(user_id=user.id, role=role, city_id=city_id))
        db.flush()


def _seed_event(
    db: Session,
    city: City,
    *,
    slug: str,
    title: str,
    description: str,
    category_slugs: list[str],
    recurrence_type: str,
    partner_id=None,
) -> Event:
    event = db.execute(select(Event).where(Event.slug == slug)).scalar_one_or_none()
    if event is not None:
        return event
    now = datetime.now(UTC)
    event = Event(
        city_id=city.id,
        partner_id=partner_id,
        title=title,
        slug=slug,
        description=description,
        languages=["fr"],
        venue_name="Montpellier",
        is_free=True,
        recurrence_type=recurrence_type,
        status="published",
        source_type="manual",
        published_at=now,
    )
    db.add(event)
    db.flush()
    cats = {
        c.slug: c
        for c in db.execute(select(Category).where(Category.slug.in_(category_slugs))).scalars()
    }
    for i, cslug in enumerate(category_slugs):
        if cslug in cats:
            db.add(
                EventCategory(event_id=event.id, category_id=cats[cslug].id, is_primary=(i == 0))
            )
    for start in generate_occurrence_starts(now + timedelta(days=3), recurrence_type):
        db.add(
            EventOccurrence(
                event_id=event.id,
                start_at=start,
                capacity=50,
                checkin_code=new_checkin_code(),
                status="scheduled",
            )
        )
    db.flush()
    return event


def _seed_source(db: Session, city: City) -> Source:
    source = db.execute(
        select(Source).where(Source.name == "Montpellier Demo Scraper")
    ).scalar_one_or_none()
    if source is None:
        fixture = str(
            Path(__file__).resolve().parents[2]
            / "tests"
            / "fixtures"
            / "sources"
            / "montpellier_demo.json"
        )
        source = Source(
            name="Montpellier Demo Scraper",
            type="scraper",
            adapter_key="fixture_scraper",
            city_id=city.id,
            config={"fixture_path": fixture},
            schedule=None,  # fixture/offline source: manual-only, never auto-run by the scheduler
            is_active=True,
        )
        db.add(source)
        db.flush()
    return source


def _seed_opendatasoft_source(db: Session, city: City) -> Source:
    """Real `api` source (ADR-036): Occitanie "agenda des sorties" filtered to Montpellier.
    Run it via POST /internal/sources/{id}/run (needs network + LLM for categorization)."""
    name = "Occitanie — Agenda des sorties (Montpellier)"
    config = {
        "base_url": "https://data.laregion.fr",
        "dataset_id": "agendas-participatif-des-sorties-en-occitanie",
        "where": 'commune="Montpellier"',
        "min_date_field": "date_debut",  # incremental: only today-or-later (ADR-036)
        "order_by": "date_debut asc",  # soonest upcoming first
        "page_size": 100,  # paginated; pulls all upcoming, not a first-page slice
        "max_records": 500,  # safety ceiling (logged if hit); a city agenda stays under
        "city_slug": "montpellier",
        "field_map": {
            "title": "titre",
            "description": "description",
            "source_url": "url",
            "start_at": "date_debut",
            "venue_name": "commune",
            "address": "adresse",
        },
    }
    # Upsert by name: refresh the config of an existing row (so seeding re-applies tuning like the
    # pagination/date-window keys) without creating a duplicate source.
    source = db.execute(select(Source).where(Source.name == name)).scalar_one_or_none()
    if source is None:
        source = Source(name=name, type="api", adapter_key="opendatasoft")
        db.add(source)
    source.type = "api"
    source.adapter_key = "opendatasoft"
    source.city_id = city.id
    source.config = config
    # Weekly, Monday 07:00 UTC. Spread additional sources onto distinct weekdays (`0 7 * * <N>`)
    # so they don't all run the same day; the run-due scheduler honors each source's cron (ADR-036).
    source.schedule = "0 7 * * 1"
    source.is_active = True
    db.flush()
    return source


def _seed_message_templates(db: Session) -> None:
    for locale in ("fr", "en", "es"):
        exists = db.execute(
            select(MessageTemplate).where(
                MessageTemplate.key == "event_recommendation",
                MessageTemplate.channel == "email",
                MessageTemplate.locale == locale,
            )
        ).scalar_one_or_none()
        if exists is None:
            db.add(
                MessageTemplate(
                    key="event_recommendation",
                    channel="email",
                    provider="brevo",
                    provider_template_ref=f"reco-email-{locale}",
                    locale=locale,
                    status="approved",
                )
            )
    db.flush()


def seed_dev(db: Session) -> dict[str, object]:
    """Create the full local dev fixture set. Idempotent."""
    city = seed_city(db)
    categories = seed_categories(db)

    member = _upsert_user(db, "user@newhere.io", "Membre Démo", city.id)
    admin = _upsert_user(db, "admin@newhere.io", "Admin Démo", city.id)
    _ensure_role(db, admin, "super_admin", None)
    partner_admin = _upsert_user(db, "partner@newhere.io", "Partenaire Démo", city.id)

    org = db.execute(
        select(Organization).where(Organization.name == "Montpellier Events Co")
    ).scalar_one_or_none()
    if org is None:
        org = Organization(name="Montpellier Events Co", type="partner")
        db.add(org)
        db.flush()
    membership = db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org.id,
            OrganizationMember.user_id == partner_admin.id,
        )
    ).scalar_one_or_none()
    if membership is None:
        db.add(
            OrganizationMember(
                organization_id=org.id, user_id=partner_admin.id, role="partner_admin"
            )
        )
        db.flush()
    partner = db.execute(
        select(Partner).where(Partner.organization_id == org.id, Partner.city_id == city.id)
    ).scalar_one_or_none()
    if partner is None:
        partner = Partner(
            organization_id=org.id,
            city_id=city.id,
            name="Montpellier Events Co",
            description="Partenaire de démonstration.",
            status="active",
        )
        db.add(partner)
        db.flush()

    non_recurring = _seed_event(
        db,
        city,
        slug="concert-au-parc",
        title="Concert au parc",
        description="Un concert en plein air pour découvrir des artistes locaux.",
        category_slugs=["concert", "outdoor"],
        recurrence_type="none",
        partner_id=partner.id,
    )
    weekly = _seed_event(
        db,
        city,
        slug="running-hebdo",
        title="Running hebdomadaire",
        description="Sortie running conviviale chaque semaine.",
        category_slugs=["sport", "outdoor"],
        recurrence_type="weekly",
    )
    source = _seed_source(db, city)
    _seed_opendatasoft_source(db, city)
    _seed_message_templates(db)

    return {
        "city": city,
        "categories": categories,
        "member": member,
        "admin": admin,
        "partner_admin": partner_admin,
        "partner": partner,
        "events": [non_recurring, weekly],
        "source": source,
    }


def main() -> None:
    from app.db.session import SessionLocal

    db = SessionLocal()
    try:
        result = seed_dev(db)
        db.commit()
        city = result["city"]
        print(f"Seeded city={city.slug!r} with users: user@/admin@/partner@newhere.io")  # type: ignore[attr-defined]
    finally:
        db.close()


if __name__ == "__main__":
    main()
