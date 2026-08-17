"""User stories — a signalement can actually be handled, and a block actually blocks (ADR-079).

Anchored to 08-acceptance-tests.md → "Post-event matching and moderation".

The 2026-08-17 audit found the moderation queue to be a wall of text with no action on it, on a
product that offers a "Romantique" mode to people who have just arrived in a city. Nat's own
feedback found the other half: you could only block from the event where you met, and the person
you blocked stayed in your own Rencontres list.
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def _matched_pair(db, client, actor, make_city, make_user, grant_role, auth_headers):
    """Two members who attended the same occurrence and matched, so each sees the other in
    /matches. Returns (city, alice, bob)."""
    from datetime import UTC, datetime, timedelta

    from app.db.seed import seed_categories
    from app.models.participant import EventParticipant

    seed_categories(db)
    city = make_city()
    admin = make_user("mod-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    ev = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Apéro des nouveaux",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
            "status": "published",
        },
    ).json()
    occ_id = ev["occurrences"][0]["id"]

    alice = make_user("alice@newhere.io", city_id=city.id)
    bob = make_user("bob@newhere.io", city_id=city.id)
    for user in (alice, bob):
        actor(user).post(f"/occurrences/{occ_id}/register", {"match_opt_in": True})

    # Both attended — matching only considers attendees (ADR-024).
    for p in db.query(EventParticipant).filter_by(occurrence_id=occ_id).all():
        p.attendance_status = "attended"
    db.commit()

    parts = actor(alice).get(f"/occurrences/{occ_id}/participants").json()
    bob_pid = next(p["participant_id"] for p in parts if p["user_id"] == str(bob.id))
    parts_b = actor(bob).get(f"/occurrences/{occ_id}/participants").json()
    alice_pid = next(p["participant_id"] for p in parts_b if p["user_id"] == str(alice.id))

    actor(alice).post(
        f"/occurrences/{occ_id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "friend"},
    )
    actor(bob).post(
        f"/occurrences/{occ_id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "friend"},
    )
    return city, alice, bob


def test_story_member_blocks_from_connections_and_the_person_disappears(
    db, client, actor, make_city, make_user, grant_role, auth_headers
):
    """En tant que membre, je bloque quelqu'un directement depuis « Rencontres », et il disparaît
    aussitôt de ma liste — sans avoir à retourner sur l'événement où je l'ai rencontré (ADR-079).

    C'était le bug : le blocage n'existait que dans la liste des participants d'un événement, et
    la personne bloquée restait affichée, coordonnées comprises, chez celui qui l'avait bloquée."""
    city, alice, bob = _matched_pair(
        db, client, actor, make_city, make_user, grant_role, auth_headers
    )

    assert [m["display_name"] for m in actor(alice).get("/matches").json()]
    assert str(bob.id) in {m["user_id"] for m in actor(alice).get("/matches").json()}

    blocked = actor(alice).post("/matches/block", {"user_id": str(bob.id)})
    assert blocked.status_code == 204

    # Disparu des deux côtés : le blocage est symétrique pour la visibilité.
    assert actor(alice).get("/matches").json() == []
    assert actor(bob).get("/matches").json() == []

    # Idempotent : re-bloquer ne casse rien.
    assert actor(alice).post("/matches/block", {"user_id": str(bob.id)}).status_code == 204


def test_story_admin_suspends_a_reported_member_who_is_then_locked_out(
    db, client, actor, make_city, make_user, grant_role, auth_headers
):
    """En tant qu'admin, je traite un signalement en suspendant le compte visé : il est prévenu
    par email, il ne peut plus se connecter, et le signalement porte qui a tranché et pourquoi.

    La file de modération était en lecture seule : aucun bouton, aucune suite possible."""
    city, alice, bob = _matched_pair(
        db, client, actor, make_city, make_user, grant_role, auth_headers
    )
    admin = make_user("mod-boss@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    reported = actor(alice).post(
        "/matches/report",
        {"user_id": str(bob.id), "reason": "harassment", "details": "Messages insistants"},
    )
    assert reported.status_code == 204

    queue = actor(admin).get("/admin/reports?status=open").json()
    assert len(queue) == 1
    row = queue[0]
    assert row["reported_user_id"] == str(bob.id)
    assert row["reported_name"] == bob.display_name
    assert row["reported_account_status"] == "active"
    assert row["reports_against_user"] == 1
    assert row["resolution"] is None

    resolved = actor(admin).post(
        f"/admin/reports/{row['id']}/resolve",
        {"action": "suspend", "note": "Comportement confirmé"},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "reviewed"
    assert resolved.json()["resolution"] == "suspend"
    assert resolved.json()["resolution_note"] == "Comportement confirmé"
    assert resolved.json()["reported_account_status"] == "suspended"

    # Le compte suspendu est verrouillé, avec un code d'erreur qui le dit.
    locked = actor(bob).get("/matches")
    assert locked.status_code == 401
    assert locked.json()["code"] == "account_suspended"

    # Un signalement déjà traité ne se retraite pas.
    again = actor(admin).post(f"/admin/reports/{row['id']}/resolve", {"action": "dismiss"})
    assert again.status_code == 409 and again.json()["code"] == "report_already_resolved"

    # Et la file « ouvert » est vide.
    assert actor(admin).get("/admin/reports?status=open").json() == []


def test_story_admin_dismisses_a_report_without_touching_the_account(
    db, client, actor, make_city, make_user, grant_role, auth_headers
):
    """En tant qu'admin, je peux classer un signalement sans suite : il est archivé avec sa
    décision, et le compte visé reste actif (ADR-079)."""
    city, alice, bob = _matched_pair(
        db, client, actor, make_city, make_user, grant_role, auth_headers
    )
    admin = make_user("mod-calm@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    actor(alice).post("/matches/report", {"user_id": str(bob.id), "reason": "spam"})
    row = actor(admin).get("/admin/reports?status=open").json()[0]

    out = actor(admin).post(f"/admin/reports/{row['id']}/resolve", {"action": "dismiss"}).json()
    assert out["resolution"] == "dismiss"
    assert out["reported_account_status"] == "active"
    assert actor(bob).get("/matches").status_code == 200

    unknown = actor(admin).post(f"/admin/reports/{row['id']}/resolve", {"action": "banish"})
    assert unknown.status_code == 422
    assert unknown.json()["code"] == "invalid_moderation_action"


def test_story_admin_reinstates_a_suspended_member(
    db, client, actor, make_city, make_user, grant_role, auth_headers
):
    """En tant qu'admin, je peux suspendre puis réactiver un compte depuis la fiche membre,
    en dehors de tout signalement — une suspension n'est pas une suppression (ADR-079)."""
    from app.db.seed import seed_categories

    seed_categories(db)
    city = make_city()
    admin = make_user("reinstate-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    member = make_user("reinstate-member@newhere.io", city_id=city.id)

    assert (
        actor(admin).post(f"/admin/users/{member.id}/suspension", {"suspended": True}).status_code
        == 204
    )
    assert actor(member).get("/matches").status_code == 401

    assert (
        actor(admin).post(f"/admin/users/{member.id}/suspension", {"suspended": False}).status_code
        == 204
    )
    assert actor(member).get("/matches").status_code == 200

    # Un admin ne peut pas se suspendre lui-même (il se couperait l'accès à l'outil).
    self_harm = actor(admin).post(f"/admin/users/{admin.id}/suspension", {"suspended": True})
    assert self_harm.status_code == 403
