"""User story — scraped-event dedup by embedding similarity (ADR-029)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.db.seed import seed_categories

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


def _candidate(title, description, slug):
    return {
        "source_url": "https://example.com/a",
        "raw_title": title,
        "title": title,
        "description": description,
        "city_slug": "montpellier",
        "category_slugs": [slug],
        "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
    }


def test_story_ingestion_flags_duplicate_by_embedding(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Ingestion : un candidat au contenu identique à un événement publié indexé est signalé
    « doublon probable » (similarité embeddings) ; un candidat sans rapport reste « unique »."""
    seed_categories(db)
    city = make_city()
    admin = make_user("dedup-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    client.post(
        "/events",
        headers=head,
        json={
            "title": "Soirée Jazz au Port",
            "description": "Concert de jazz au port de plaisance",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    )
    # Indexer l'event (même index in-memory que l'ingestion via le client de test).
    embedded = client.post("/internal/embeddings/run", headers=_INTERNAL).json()
    assert embedded["embedded"] == 1

    # Candidat au contenu identique → doublon probable (cosine ≈ 1.0 en stub déterministe).
    dup = client.post(
        "/internal/scraped-events",
        headers=_INTERNAL,
        json={
            "candidates": [
                _candidate("Soirée Jazz au Port", "Concert de jazz au port de plaisance", "concert")
            ]
        },
    ).json()
    assert dup[0]["duplicate_status"] == "duplicate_suggested"
    assert dup[0]["similarity_score"] >= get_settings().dedup_similarity_threshold

    # Candidat sans rapport → unique.
    uniq = client.post(
        "/internal/scraped-events",
        headers=_INTERNAL,
        json={
            "candidates": [
                _candidate("Tournoi de pétanque", "Compétition sportive amicale", "sport")
            ]
        },
    ).json()
    assert uniq[0]["duplicate_status"] == "unique"
