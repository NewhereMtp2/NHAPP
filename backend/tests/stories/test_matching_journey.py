"""User stories — post-event matching foundations (M8, ADR-024/047)."""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def _subscribed_member(signup, email: str):
    me = signup(email)
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    return me


def test_story_attendees_who_opted_in_see_each_other(signup, published_occurrence):
    """Deux participants ayant opté pour le matching et présents se voient mutuellement dans la
    liste post-event ; un présent non opté est exclu et ne peut pas voir la liste."""
    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-m@newhere.io")
    bob = _subscribed_member(signup, "bob-m@newhere.io")
    carol = _subscribed_member(signup, "carol-m@newhere.io")

    # Alice & Bob opt into matching; Carol does not.
    alice.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    bob.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    carol.post(f"/occurrences/{occ.id}/register", {"match_opt_in": False})

    # Everyone checks in via the QR code.
    for m in (alice, bob, carol):
        assert (
            m.post(
                f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code}
            ).status_code
            == 200
        )

    # Alice sees exactly Bob (matchable), not Carol (opted out), nor herself.
    listed = alice.get(f"/occurrences/{occ.id}/participants")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["display_name"] == bob.get("/me").json()["display_name"]

    # Carol opted out → she is not a matchable participant and cannot view the list.
    refused = carol.get(f"/occurrences/{occ.id}/participants")
    assert refused.status_code == 403
    assert refused.json()["code"] == "not_a_participant"


def test_story_non_attendee_cannot_see_participants(signup, published_occurrence):
    """Un abonné qui n'a pas participé ne peut pas voir la liste de rencontres."""
    occ = published_occurrence
    outsider = _subscribed_member(signup, "outsider@newhere.io")
    refused = outsider.get(f"/occurrences/{occ.id}/participants")
    assert refused.status_code == 403
    assert refused.json()["code"] == "not_a_participant"
