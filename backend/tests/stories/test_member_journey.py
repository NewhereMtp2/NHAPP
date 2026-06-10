"""User stories — member journey (mirror of 08-acceptance-tests.md).

Each test is one story (docstring) driven entirely through the API. New feature → new story.
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_member_signs_up_pays_registers_and_checks_in(signup, published_occurrence):
    """Membre : je m'inscris, je paie l'abonnement, je m'inscris à un event, je check-in (QR)."""
    me = signup("alice@newhere.io")

    # Sans abonnement, l'app est verrouillée (ADR-016).
    assert me.get("/events").status_code == 402

    # Je paie (Stripe stub) → webhook simulé → abonnement actif.
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    done = me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    assert done.status_code == 200 and done.json()["status"] == "active"

    # Je règle ma ville + centres d'intérêt, l'app est déverrouillée.
    me.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})
    assert me.get("/events").status_code == 200

    # Je m'inscris à une occurrence.
    occ = published_occurrence
    reg = me.post(f"/occurrences/{occ.id}/register")
    assert reg.status_code == 200 and reg.json()["status"] == "registered"

    # Je check-in en scannant le QR (code porté par le QR).
    chk = me.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})
    assert chk.status_code == 200
    assert chk.json()["attendance_status"] == "attended"
    assert chk.json()["checkin_method"] == "qr"


def test_story_member_without_subscription_is_gated(signup, published_occurrence):
    """En tant que membre non abonné : l'app me renvoie 402 et je ne peux pas m'inscrire."""
    me = signup("bob@newhere.io")
    assert me.get("/recommendations/events").status_code == 402
    assert me.post(f"/occurrences/{published_occurrence.id}/register").status_code == 402
