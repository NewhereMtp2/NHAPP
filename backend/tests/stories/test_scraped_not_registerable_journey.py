"""User story — an ingested event is a pointer to someone else's page, not an admission
(ADR-036/017)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.db.seed import seed_categories

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


def test_story_nobody_can_register_to_a_scraped_event(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Événement scrapé : NewHere ne le gère pas — ni siège, ni encaissement, ni check-in — donc
    ni un membre ni un visiteur anonyme ne peut s'y inscrire ; la page d'origine fait foi."""
    seed_categories(db)
    city = make_city()
    admin = make_user("scrape-guard-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    posted = client.post(
        "/internal/scraped-events/raw",
        headers=_INTERNAL,
        json={
            "items": [
                {
                    "source_url": "https://example.com/concert-jazz",
                    "raw_title": "page-brute",
                    "raw_content": "Concert Jazz au Port\nUne soirée jazz.",
                    "city_slug": "montpellier",
                    "category_slugs": ["concert"],
                    "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
                }
            ]
        },
    )
    assert posted.status_code == 200, posted.text
    scraped_id = posted.json()[0]["id"]

    event = client.post(
        f"/admin/scraped-events/{scraped_id}/approve", headers=auth_headers(admin)
    ).json()
    assert event["status"] == "published" and event["source_type"] == "scraper"
    occurrence_id = event["occurrences"][0]["id"]

    # Un membre abonné : refusé côté serveur, quoi que propose l'UI.
    me = signup("scrape-guard-member@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    refused = me.post(f"/occurrences/{occurrence_id}/register")
    assert refused.status_code == 422, refused.text
    assert refused.json()["code"] == "event_not_registerable"

    # La surface publique anonyme aussi (ADR-017).
    anon = client.post(
        f"/public/occurrences/{occurrence_id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Alice",
            "email": "alice@example.com",
            "match_opt_in": False,
        },
    )
    assert anon.status_code == 422 and anon.json()["code"] == "event_not_registerable"

    # Et l'admin ne peut pas non plus « gérer » l'event scrapé (ni admettre quelqu'un) : la
    # surface de gestion/présence est fermée pour un event que NewHere ne gère pas.
    managed = client.get(f"/occurrences/{occurrence_id}/manage", headers=auth_headers(admin))
    assert managed.status_code == 422 and managed.json()["code"] == "event_not_registerable"

    # Le seul chemin d'inscription reste la page de l'organisateur.
    assert event["source_url"] == "https://example.com/concert-jazz"


def test_story_first_party_event_stays_registerable(signup, published_occurrence):
    """Contre-épreuve : la garde ne vise que les événements scrapés — un événement NewHere ou
    partenaire reste inscriptible."""
    me = signup("scrape-guard-control@newhere.io")
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})

    ok = me.post(f"/occurrences/{published_occurrence.id}/register")
    assert ok.status_code == 200 and ok.json()["status"] == "registered"
