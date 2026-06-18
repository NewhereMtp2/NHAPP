"""User stories — single active city, hidden from the UI (ADR-013/057).

Anchored to 08-acceptance-tests.md: city is the tenant; at launch a single active city is
resolved server-side and users/content auto-assign to it — no city picker.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def test_story_new_member_sees_active_city_without_choosing_it(signup, published_occurrence):
    """Nouveau membre : je m'inscris et je suis rattaché automatiquement à la ville active ;
    après abonnement je vois ses événements sans jamais avoir choisi de ville."""
    occ = published_occurrence  # un event publié dans la ville active

    me = signup("newbie@newhere.io")
    # Auto-assignation à la ville active, sans aucun PATCH /profile (ADR-057).
    assert me.get("/me").json()["city_id"] == str(occ.city.id)

    # Abonnement (Stripe stub) — la seule étape de déverrouillage de l'app (ADR-016).
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})

    events = me.get("/events")
    assert events.status_code == 200
    assert any(e["slug"] == occ.slug for e in events.json())


def test_story_admin_creates_event_without_city(actor, db, make_city, make_user, grant_role):
    """Admin : je crée un événement sans champ ville ; il atterrit dans la ville active."""
    seed_categories(db)
    active = make_city()  # la ville active (ACTIVE_CITY_SLUG)
    admin = make_user("active-city-admin@newhere.io", city_id=active.id)
    grant_role(admin, "super_admin")

    detail = (
        actor(admin)
        .post(
            "/events",
            {
                "title": "Event sans ville",
                "category_slugs": ["concert"],
                "primary_category_slug": "concert",
                "recurrence_type": "none",
                "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
                "status": "published",
            },
        )
        .json()
    )
    assert detail["city_id"] == str(active.id)


def test_story_admin_creates_offer_without_city(actor, db, make_city, make_user, grant_role):
    """Admin : je crée une offre NewHere sans champ ville ; elle atterrit dans la ville active."""
    seed_categories(db)
    active = make_city()  # la ville active (ACTIVE_CITY_SLUG)
    admin = make_user("active-city-offer-admin@newhere.io", city_id=active.id)
    grant_role(admin, "super_admin")

    detail = (
        actor(admin)
        .post(
            "/offers",
            {
                "title": "Offre sans ville",
                "offer_type": "local_promotion",
                "status": "published",
            },
        )
        .json()
    )
    assert detail["city_id"] == str(active.id)
