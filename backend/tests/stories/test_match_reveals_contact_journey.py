"""User stories — a match reveals the other person's contact channels (ADR-024).

When two attendees match (reciprocal intent), each can see the other's filled contact channels
(phone/WhatsApp/Telegram/Instagram for accounts, email for anonymous), gated by social_visibility.
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def _member(signup, email, contact):
    me = signup(email)
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", contact)
    return me


def _attend_matchable(me, occ):
    me.post(f"/occurrences/{occ.id}/register")
    me.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})
    me.post(f"/occurrences/{occ.id}/matchable", {"opt_in": True, "consent": True})


def _other_pid(me, occ):
    return me.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]


def _intent(me, occ, to_pid):
    return me.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": to_pid, "relationship_type": "friend"},
    )


def test_story_match_reveals_each_others_contact(signup, published_occurrence):
    """Deux membres renseignent leurs coordonnées, matchent, et chacun voit dans « Mes connexions »
    les canaux remplis de l'autre (les vides restent masqués)."""
    occ = published_occurrence
    alice = _member(
        signup,
        "alice-c@newhere.io",
        {"phone": "+33611111111", "whatsapp": "+33611111111", "instagram": "@alice"},
    )
    bob = _member(signup, "bob-c@newhere.io", {"telegram": "@bob"})
    _attend_matchable(alice, occ)
    _attend_matchable(bob, occ)

    _intent(alice, occ, _other_pid(alice, occ))
    assert _intent(bob, occ, _other_pid(bob, occ)).json()["matched"] is True

    alice_view = alice.get("/matches").json()[0]["contact"]
    assert alice_view["telegram"] == "@bob"  # Bob only set telegram
    assert alice_view["phone"] is None

    bob_view = bob.get("/matches").json()[0]["contact"]
    assert bob_view["phone"] == "+33611111111"
    assert bob_view["instagram"] == "@alice"
    assert bob_view["telegram"] is None  # Alice didn't set telegram


def test_story_never_hides_contact_even_on_match(signup, published_occurrence):
    """Un membre en social_visibility='never' n'expose jamais ses coordonnées, même après un match ;
    l'autre, lui, reste visible."""
    occ = published_occurrence
    secret = _member(
        signup, "secret-c@newhere.io", {"phone": "+33600000000", "social_visibility": "never"}
    )
    open_m = _member(signup, "open-c@newhere.io", {"phone": "+33611111111"})
    _attend_matchable(secret, occ)
    _attend_matchable(open_m, occ)

    _intent(secret, occ, _other_pid(secret, occ))
    assert _intent(open_m, occ, _other_pid(open_m, occ)).json()["matched"] is True

    # The opted-out member's contact is hidden from their match.
    assert open_m.get("/matches").json()[0]["contact"]["phone"] is None
    # The other member is still visible.
    assert secret.get("/matches").json()[0]["contact"]["phone"] == "+33611111111"
