"""User stories — the catalogue only shows what is still attendable, in date order (ADR-078).

Anchored to 08-acceptance-tests.md → "Découverte" (le fil ne propose que des événements à
venir, triés par date) et "Surfaces" (la surface membre est la même pour tout le monde).

These cover the three findings of the 2026-08-17 client audit that turned out to be real:
a Discover feed full of finished events, a staff account seeing a different member surface
from a member's, and accented titles producing broken slugs.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories
from app.models.event import Event

pytestmark = pytest.mark.story


def _event(city_id, title, *, in_days, status="published"):
    return {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=in_days)).isoformat(),
        "status": status,
    }


def _subscribed_member(signup, email: str, **profile):
    m = signup(email)
    sub = m.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    m.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    m.patch("/profile", {"city_slug": "montpellier", **profile})
    return m


def test_story_member_discovers_only_events_still_ahead_soonest_first(
    db, client, make_city, make_user, grant_role, auth_headers, signup
):
    """En tant que membre, je ne vois dans le catalogue que des événements qui ont encore une
    date à venir, du plus proche au plus lointain — jamais un événement terminé (ADR-078).

    C'était le bug remonté par l'audit du 17/08 : 9 cartes sur 11 affichaient « plus de date à
    venir » et un bouton grisé, parce que le listing triait par date de création."""
    seed_categories(db)
    city = make_city()
    admin = make_user("fresh-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    # Créé en dernier mais il a lieu en premier → il doit remonter en tête.
    client.post("/events", headers=head, json=_event(city.id, "Terminé", in_days=-10))
    client.post("/events", headers=head, json=_event(city.id, "Dans un mois", in_days=30))
    client.post("/events", headers=head, json=_event(city.id, "Demain", in_days=1))

    member = _subscribed_member(signup, "fresh-member@newhere.io")
    titles = [e["title"] for e in member.get("/events").json()]

    assert "Terminé" not in titles
    assert titles == ["Demain", "Dans un mois"]
    # Et chaque carte listée porte bien une date à afficher.
    assert all(e["next_occurrence_start"] for e in member.get("/events").json())


def test_story_finished_event_leaves_the_recommendation_feed(
    db, client, make_city, make_user, grant_role, auth_headers, signup
):
    """Mes recommandations ne me proposent jamais un événement dont toutes les dates sont
    passées, que je sois recommandé par centres d'intérêt ou en démarrage à froid (ADR-078)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("reco-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    over = client.post("/events", headers=head, json=_event(city.id, "Concert fini", in_days=-5))
    live = client.post("/events", headers=head, json=_event(city.id, "Concert à venir", in_days=5))
    over_id, live_id = over.json()["id"], live.json()["id"]

    # Démarrage à froid (aucun signal) : la liste populaire ne doit pas ressortir le passé.
    cold = _subscribed_member(signup, "reco-cold@newhere.io")
    cold_ids = {i["event_id"] for i in cold.get("/recommendations/events").json()["items"]}
    assert live_id in cold_ids
    assert over_id not in cold_ids

    # Chemin embeddings (le membre a une préférence) : même règle.
    warm = _subscribed_member(signup, "reco-warm@newhere.io", preferred_category_slugs=["concert"])
    warm_ids = {i["event_id"] for i in warm.get("/recommendations/events").json()["items"]}
    assert live_id in warm_ids
    assert over_id not in warm_ids


def test_story_staff_browsing_the_member_surface_sees_the_member_surface(
    db, client, actor, make_city, make_user, make_partner, grant_role, auth_headers
):
    """En tant qu'admin, quand je parcours l'app comme un membre, je vois exactement ce qu'un
    membre voit : ni brouillon, ni offre expirée, ni offre en attente de validation (ADR-078).

    Sans ça la surface membre est intestable depuis un compte staff — c'est ce qui a fait
    conclure à tort à l'audit que des offres périmées étaient servies aux membres."""
    seed_categories(db)
    city = make_city()
    admin = make_user("surface-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    owner = make_user("surface-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)

    client.post("/events", headers=head, json=_event(city.id, "Publié", in_days=5))
    client.post(
        "/events", headers=head, json=_event(city.id, "Brouillon", in_days=5, status="draft")
    )

    yesterday = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    client.post(
        "/offers",
        headers=head,
        json={"title": "Offre en cours", "city_id": str(city.id), "status": "published"},
    )
    client.post(
        "/offers",
        headers=head,
        json={
            "title": "Offre expirée",
            "city_id": str(city.id),
            "status": "published",
            "ends_at": yesterday,
        },
    )
    # Une offre partenaire non encore validée (ADR-072) ne doit pas non plus fuiter.
    actor(owner).post("/offers", {"partner_id": str(partner.id), "title": "Offre à valider"})

    event_titles = [e["title"] for e in client.get("/events", headers=head).json()]
    assert event_titles == ["Publié"]

    offer_titles = [o["title"] for o in client.get("/offers", headers=head).json()]
    assert offer_titles == ["Offre en cours"]

    # La vue éditoriale reste accessible, mais elle se demande explicitement.
    drafts = [e["title"] for e in client.get("/events?status=draft", headers=head).json()]
    assert drafts == ["Brouillon"]


def test_story_accented_title_keeps_a_readable_shareable_link(
    db, client, make_city, make_user, grant_role, auth_headers
):
    """Un événement au titre accentué a une URL lisible (les accents sont translittérés, pas
    supprimés), et un lien partagé sous l'ancien slug continue de fonctionner (ADR-078)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("slug-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    created = client.post(
        "/events",
        headers=head,
        json=_event(city.id, "Discovery Day – Saint Guilhem le Désert", in_days=7),
    ).json()
    assert created["slug"] == "discovery-day-saint-guilhem-le-desert"

    # Le lien historique (accents perdus) reste résolvable via previous_slug.
    row = db.get(Event, uuid.UUID(created["id"]))
    row.previous_slug = "discovery-day-saint-guilhem-le-d-sert"
    db.commit()

    old_link = client.get(f"/events/{row.previous_slug}", headers=head)
    assert old_link.status_code == 200
    assert old_link.json()["id"] == created["id"]
