"""User story — LLM structuring of unstructured source items (ADR-054)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.db.seed import seed_categories

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


def test_story_internal_structures_raw_candidates(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Ingestion : une source pousse du texte brut non structuré ; le seam LLM `structure()` en
    dérive le titre/description, le candidat entre en file de revue et un admin peut le publier."""
    seed_categories(db)
    city = make_city()
    admin = make_user("structure-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    raw = {
        "source_url": "https://example.com/e1",
        "raw_title": "page-brute-1",
        "raw_content": "Concert Jazz au Port\nUne soirée jazz exceptionnelle au port de plaisance.",
        "city_slug": "montpellier",
        "category_slugs": ["concert"],
        "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
    }
    posted = client.post("/internal/scraped-events/raw", headers=_INTERNAL, json={"items": [raw]})
    assert posted.status_code == 200
    rows = posted.json()
    assert len(rows) == 1 and rows[0]["review_status"] == "pending"
    scraped_id = rows[0]["id"]

    # En approuvant, l'event publié porte le titre dérivé par structure() (1re ligne du texte brut).
    approved = client.post(
        f"/admin/scraped-events/{scraped_id}/approve", headers=auth_headers(admin)
    )
    assert approved.status_code == 200
    assert approved.json()["title"] == "Concert Jazz au Port"
    # An approved scraped event is NewHere-curated: source_type flags it so the UI can render
    # "Sélectionné par NewHere" rather than authored-by (the publisher stays the NewHere brand).
    assert approved.json()["source_type"] == "scraper"
    # The origin page survives approval and stays exposed: an ingested event is only a summary,
    # so the member needs a way back to the organizer's own page.
    assert approved.json()["source_url"] == "https://example.com/e1"
