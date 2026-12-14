"""User stories — the arrival profile referential and A1 onboarding (ADR-091).

Anchored on 08-acceptance-tests "Onboarding A1 & arrival referential (ADR-091)".
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

pytestmark = pytest.mark.story


def _month(offset: int) -> str:
    now = datetime.now(UTC)
    idx = now.year * 12 + now.month - 1 + offset
    return f"{idx // 12:04d}-{idx % 12 + 1:02d}"


def test_story_newcomer_answers_the_five_questions_and_resumes_where_they_left(signup):
    """En tant que nouvel arrivant, je réponds aux 5 questions une par une, chaque réponse est
    enregistrée tout de suite, et si je quitte je reprends exactement à la question suivante."""
    me = signup("a1-newcomer@newhere.io")

    start = me.get("/profile/onboarding").json()
    assert start["next_key"] == "arrival_month"
    assert start["remaining"] == 5 and not start["completed"]

    me.put("/profile/onboarding/arrival_month", {"value": _month(2)})
    me.put("/profile/onboarding/situation", {"value": ["student", "family"]})

    # The member leaves, comes back: resume on Q3, progress kept.
    resumed = me.get("/profile/onboarding").json()
    assert resumed["next_key"] == "districts"
    assert resumed["answered_count"] == 2
    assert resumed["arrival_status"] == "not_arrived"

    # Q3 is the only skippable question.
    assert (
        me.put("/profile/onboarding/languages", {"skipped": True}).json()["code"]
        == "onboarding_question_required"
    )
    me.put("/profile/onboarding/districts", {"skipped": True})
    me.put("/profile/onboarding/languages", {"value": ["fr", "Portugais"]})
    done = me.put(
        "/profile/onboarding/priority_needs", {"value": ["housing", "paperwork", "social"]}
    ).json()
    assert done["completed"] and done["next_key"] is None and done["completed_at"]

    profile = me.get("/profile").json()
    assert profile["situations"] == ["student", "family"]
    assert profile["spoken_languages"] == ["fr", "Portugais"]  # Q4 feeds spoken_languages
    assert profile["priority_needs"] == ["housing", "paperwork", "social"]
    assert profile["arrival_status"] == "not_arrived"


def test_story_newcomer_answers_are_validated(signup):
    """En tant que nouvel arrivant, je ne peux pas enregistrer de réponse hors référentiel : 3
    besoins maximum, un mois dans la fenêtre 24 mois avant / 12 mois après, des quartiers connus."""
    me = signup("a1-validation@newhere.io")

    too_many = me.put(
        "/profile/onboarding/priority_needs", {"value": ["housing", "health", "mobility", "other"]}
    )
    assert too_many.status_code == 422
    assert me.put("/profile/onboarding/arrival_month", {"value": _month(13)}).status_code == 422
    assert me.put("/profile/onboarding/arrival_month", {"value": _month(-25)}).status_code == 422
    assert me.put("/profile/onboarding/districts", {"value": ["Atlantis"]}).status_code == 422
    assert me.put("/profile/onboarding/unknown", {"value": ["x"]}).status_code == 422

    # Known districts + Métropole communes are accepted; « Je ne sais pas encore » is exclusive.
    ok = me.put("/profile/onboarding/districts", {"value": ["Antigone", "Lattes"]})
    assert ok.status_code == 200
    me.put("/profile/onboarding/districts", {"value": ["Antigone", "unknown"]})
    assert me.get("/profile").json()["districts"] == ["unknown"]

    sectors = me.get("/profile/districts").json()
    assert sectors[0]["sector"] == "Centre" and "Écusson" in sectors[0]["districts"]
    assert all("Montpellier" not in s["districts"] for s in sectors)


def test_story_answered_question_is_never_asked_again_whatever_the_door(signup):
    """En tant qu'acheteur invité qui active son compte, mes réponses de l'activation (Q1, Q5) ne
    sont jamais reposées : l'onboarding A1 saute ces questions et recalcule la progression."""
    me = signup("b1-activation@newhere.io")
    me.put("/profile/onboarding/arrival_month", {"value": _month(-1), "source": "activation_b1"})
    me.put(
        "/profile/onboarding/priority_needs", {"value": ["employment"], "source": "activation_b1"}
    )

    state = me.get("/profile/onboarding").json()
    assert state["next_key"] == "situation"
    assert state["answered_count"] == 2 and state["remaining"] == 3
    assert state["arrival_status"] == "recent"

    # Still editable afterwards from « Mon profil ».
    me.put("/profile/onboarding/arrival_month", {"value": _month(-6), "source": "profile"})
    assert me.get("/profile").json()["arrival_status"] == "settled"
    assert me.put("/profile/onboarding/situation", {"value": [], "source": "x"}).status_code == 422


def test_story_newcomer_says_what_autre_means(signup):
    """En tant que nouvel arrivant retraité ou dont la situation n'est pas listée, je choisis
    « Retraité » ou « Autre » ; « Autre » me demande de préciser, en Q2 comme en Q5 (ADR-101)."""
    me = signup("a1-other@newhere.io")

    refused = me.put("/profile/onboarding/situation", {"value": ["retired", "other"]}).json()
    assert refused["code"] == "onboarding_other_text_required"
    me.put(
        "/profile/onboarding/situation",
        {"value": ["retired", "other"], "other_text": "Bénévole associatif"},
    )
    me.put(
        "/profile/onboarding/priority_needs",
        {"value": ["other"], "other_text": "Trouver un club de bridge"},
    )

    profile = me.get("/profile").json()
    assert profile["situations"] == ["retired", "other"]
    assert profile["situation_other"] == "Bénévole associatif"
    assert profile["priority_needs_other"] == "Trouver un club de bridge"

    # Dropping « Autre » drops its precision.
    me.put("/profile/onboarding/situation", {"value": ["retired"], "other_text": "ignored"})
    assert me.get("/profile").json()["situation_other"] is None
