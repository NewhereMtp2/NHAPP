"""User stories — B3 matching form: interests, languages, context, explicit consent (ADR-095).

Anchored on 08-acceptance-tests "B3 matching (ADR-095)".
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_participant_turns_matching_on_with_the_b5_form(signup, published_occurrence):
    """En tant que participant, j'active le matching avec mes centres d'intérêt, mes langues et
    le contexte (amical ou pro) ; sans cocher le consentement matching, rien n'est activé."""
    occ = published_occurrence
    me = signup("b5@example.com")
    me.post(f"/occurrences/{occ.id}/register")

    refused = me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True})
    assert refused.status_code == 422
    assert refused.json()["code"] == "matching_consent_required"

    form = {
        "opt_in": True,
        "consent": True,
        "interests": ["escalade", "jazz"],
        "languages": ["fr", "es"],
        "context": "both",
    }
    on = me.post(f"/occurrences/{occ.id}/matchable", form)
    assert on.status_code == 200 and on.json()["is_matchable"] is True

    known = me.get("/profile/matching").json()
    assert known == {
        "interests": ["escalade", "jazz"],
        "languages": ["fr", "es"],
        "context": "both",
        "consented": True,
    }
    # « langues » feeds Q4 of the arrival referential — A1 will not ask it again.
    onboarding = me.get("/profile/onboarding").json()
    languages = next(q for q in onboarding["questions"] if q["key"] == "languages")
    assert languages["answered"] is True


def test_story_consent_is_asked_once(signup, published_occurrence):
    """En tant que participant qui a déjà consenti au matching, je le réactive sans recocher."""
    occ = published_occurrence
    me = signup("once@example.com")
    me.post(f"/occurrences/{occ.id}/register")
    me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True, "consent": True})
    me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": False})

    again = me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True})
    assert again.status_code == 200 and again.json()["is_matchable"] is True
