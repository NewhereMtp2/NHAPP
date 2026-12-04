"""User stories — anonymous (public iframe) journey."""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_anonymous_registers_to_free_event_via_iframe(client, published_occurrence):
    """Visiteur anonyme (iframe) : je vois l'event public et je m'inscris sans compte."""
    occ = published_occurrence

    detail = client.get(f"/public/events/{occ.slug}")
    assert detail.status_code == 200

    reg = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@example.com",
            "match_opt_in": True,
            "matching_consent": True,
        },
    )
    assert reg.status_code == 200
    assert reg.json()["status"] == "registered"

    # Idempotent : même email, même occurrence → même inscription.
    again = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@example.com",
            "match_opt_in": True,
            "matching_consent": True,
        },
    )
    assert again.json()["id"] == reg.json()["id"]
