"""Admin « Partenaires » lot 1 (SPEC admin-partenaires, ADR-111): code, statuses, list,
invitations, suspension, archive, hard delete, history."""

from __future__ import annotations

import re
import uuid

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.audit import AdminAuditLog
from app.models.notification import Notification
from app.models.organization import Partner
from app.models.participant import EventParticipant
from app.services.partner_code import generate_partner_code, normalize_code

pytestmark = pytest.mark.story

CODE = re.compile(r"^[A-Z]{4,8}[2-9]{2}$")


def _admin(db, actor, make_city, make_user, grant_role, email="nadia@newhere.io"):
    seed_categories(db)
    city = make_city()
    admin = make_user(email, city_id=city.id, display_name="Nadia")
    grant_role(admin, "super_admin")
    return city, admin, actor(admin)


def _active_partner_with_ticket(a, signup, name="Rando Club", owner_email="owner@rando.io"):
    """A partner whose member joined, with a published event and one registered member."""
    pid = a.post("/admin/partners", {"name": name}).json()["id"]
    token = a.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    owner = signup(owner_email)
    owner.post("/partner/invitations/accept", {"token": token})
    event = owner.post(
        "/events",
        {
            "title": f"Balade {name}",
            "partner_id": pid,
            "category_slugs": ["walks"],
            "primary_category_slug": "walks",
            "recurrence_type": "none",
            "start_at": "2027-09-01T19:00:00+00:00",
            "status": "published",
        },
    ).json()
    a.post(f"/admin/events/{event['id']}/approve")
    member = signup(f"fan-{pid[:6]}@newhere.io")
    member.patch("/profile", {"city_slug": "montpellier"})
    occ_id = event["occurrences"][0]["id"]
    reg = member.post(f"/occurrences/{occ_id}/register")
    assert reg.status_code in (200, 201), reg.text
    return pid, owner, member, event, reg.json()


def test_story_admin_every_partner_has_a_unique_readable_code(
    db, actor, make_city, make_user, grant_role
):
    """Chaque partenaire reçoit à sa création un code unique au format MARINA27, même quand
    beaucoup de partenaires portent le même nom."""
    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    codes = set()
    for _ in range(30):
        pid = a.post("/admin/partners", {"name": "Marina"}).json()["id"]
        codes.add(db.get(Partner, uuid.UUID(pid)).ref_code)
    assert len(codes) == 30
    assert all(CODE.match(c) for c in codes), codes
    assert all(c.startswith(("MARINA", "MARI")) for c in codes)
    # Short or accented names are padded, never with O or I; digits never 0 or 1.
    code = generate_partner_code(db, "Éa")
    assert CODE.match(code) and code.startswith("EA") and not set(code[2:6]) & {"O", "I"}
    # Typed codes are compared without case and spaces.
    assert normalize_code(" mari na27 ") == "MARINA27"


def test_story_admin_invites_a_partner_with_or_without_email(
    db, actor, make_city, make_user, grant_role, signup
):
    """J'invite un partenaire (nom, type, email facultatif) : le code m'est montré avant l'envoi,
    sans email j'obtiens un lien à copier, et le statut passe d'Invité à Actif."""
    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    preview = a.get("/admin/partners/code-preview?name=Les Copains").json()["code"]
    assert CODE.match(preview)

    created = a.post(
        "/admin/partners/onboard", {"name": "Les Copains", "type": "city_connector"}
    ).json()
    row = created["partner"]
    assert row["status"] == "invited" and row["type"] == "city_connector"
    assert created["emailed"] is False and "/partner/accept?token=" in created["invitation_url"]
    assert row["join_url"].endswith(f"/join?ref={row['code']}")

    token = created["invitation_url"].split("token=")[1]
    signup("copain@example.com").post("/partner/invitations/accept", {"token": token})
    assert a.get(f"/admin/partners/{row['id']}").json()["status"] == "active"

    bare = a.post("/admin/partners", {"name": "Personne"}).json()
    assert a.get(f"/admin/partners/{bare['id']}").json()["status"] == "to_invite"

    # Search by code, filter by type and status.
    page = a.get(f"/admin/partners?q={row['code'].lower()}").json()
    assert [p["id"] for p in page["items"]] == [row["id"]]
    assert {p["id"] for p in a.get("/admin/partners?type=city_connector").json()["items"]} == {
        row["id"]
    }
    assert [p["id"] for p in a.get("/admin/partners?status=to_invite").json()["items"]] == [
        bare["id"]
    ]


def test_story_admin_cannot_delete_a_partner_with_history(
    db, actor, make_city, make_user, grant_role, signup
):
    """Aucun partenaire ayant un historique ne peut être supprimé, même par un appel direct à
    l'API ; un partenaire créé par erreur, lui, peut l'être."""
    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    pid, owner, *_ = _active_partner_with_ticket(a, signup)

    assert owner.delete(f"/admin/partners/{pid}").status_code == 403
    refused = a.delete(f"/admin/partners/{pid}")
    assert refused.status_code == 409
    assert refused.json()["code"] == "partner_has_history"
    assert a.get(f"/admin/partners/{pid}").status_code == 200

    # Archived, it still cannot be deleted.
    a.post(f"/admin/partners/{pid}/archive", {})
    assert a.delete(f"/admin/partners/{pid}").status_code == 409

    mistake = a.post("/admin/partners", {"name": "Doublon"}).json()["id"]
    assert a.delete(f"/admin/partners/{mistake}").status_code == 204
    assert a.get(f"/admin/partners/{mistake}").status_code == 404
    trace = db.execute(
        select(AdminAuditLog).where(AdminAuditLog.action == "partner_deleted")
    ).scalar_one()
    assert trace.before["name"] == "Doublon"


def test_story_suspending_a_partner_keeps_sold_tickets_valid(
    db, actor, make_city, make_user, grant_role, signup
):
    """Suspendre un partenaire masque ses contenus et désactive son code, sans annuler ni
    rembourser : les billets déjà vendus restent valables. L'autre associé est prévenu."""
    _, admin, a = _admin(db, actor, make_city, make_user, grant_role)
    other = make_user("julien@newhere.io", display_name="Julien")
    grant_role(other, "super_admin")
    pid, owner, member, event, reg = _active_partner_with_ticket(a, signup)

    resp = a.post(f"/admin/partners/{pid}/suspend", {"reason": "Signalement"})
    assert resp.status_code == 200 and resp.json()["status"] == "suspended"

    participant = db.get(EventParticipant, uuid.UUID(reg["id"]))
    db.refresh(participant)
    assert participant.status == "registered"  # ticket still valid, no refund
    occ_id = event["occurrences"][0]["id"]
    # The partner still checks its attendees in.
    marked = owner.post(
        f"/occurrences/{occ_id}/attendance", {"participant_id": reg["id"], "status": "attended"}
    )
    assert marked.status_code == 200

    # Hidden from the public, no new sale, no new content.
    assert member.get(f"/events/{event['slug']}").status_code == 404
    assert all(e["id"] != event["id"] for e in member.get("/events").json())
    newcomer = signup("late@newhere.io")
    newcomer.patch("/profile", {"city_slug": "montpellier"})
    assert newcomer.post(f"/occurrences/{occ_id}/register").status_code >= 400
    blocked = owner.post(
        "/events",
        {
            "title": "Nouvelle balade",
            "partner_id": pid,
            "category_slugs": ["walks"],
            "primary_category_slug": "walks",
            "recurrence_type": "none",
            "start_at": "2027-10-01T19:00:00+00:00",
        },
    )
    assert blocked.json()["code"] == "partner_suspended"

    # The other admin gets an email, not the author.
    notified = {
        n.user_id
        for n in db.execute(
            select(Notification).where(Notification.type == "admin_partner_action")
        ).scalars()
    }
    assert notified == {other.id}

    # Reactivated, the event is back.
    assert a.post(f"/admin/partners/{pid}/reactivate").json()["status"] == "active"
    assert member.get(f"/events/{event['slug']}").status_code == 200


def test_story_archiving_a_partner_cancels_nothing_and_ends_team_access(
    db, actor, make_city, make_user, grant_role, signup
):
    """Archiver un partenaire le sort de la liste par défaut et coupe l'accès de son équipe,
    mais n'annule aucune date : les billets vendus restent valables."""
    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    pid, owner, _, _, reg = _active_partner_with_ticket(a, signup)

    assert a.post(f"/admin/partners/{pid}/archive", {}).json()["status"] == "archived"
    participant = db.get(EventParticipant, uuid.UUID(reg["id"]))
    db.refresh(participant)
    assert participant.status == "registered"
    assert all(p["id"] != pid for p in a.get("/admin/partners").json()["items"])
    assert [p["id"] for p in a.get("/admin/partners?status=archived").json()["items"]] == [pid]
    assert all(p["id"] != pid for p in owner.get("/partner/context").json() or [])
    # Archived is final for reactivation.
    assert a.post(f"/admin/partners/{pid}/reactivate").status_code == 409


def test_story_admin_reminds_and_cancels_invitations(db, actor, make_city, make_user, grant_role):
    """Je relance une invitation (unitaire ou toutes celles sans réponse depuis 7 jours) et
    j'annule une invitation : rien n'est supprimé, tout reste dans l'historique."""
    from datetime import UTC, datetime, timedelta

    from app.models.invitation import PartnerInvitation

    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    pid = a.post("/admin/partners/onboard", {"name": "Atelier", "email": "a@atelier.fr"}).json()[
        "partner"
    ]["id"]
    inv = a.get(f"/admin/partners/{pid}/invitations").json()[0]

    reminded = a.post(f"/admin/partners/{pid}/invitations/{inv['id']}/remind").json()
    assert reminded["reminded_at"] is not None

    # Age it past 7 days: the banner counts it and « Relancer tout » picks it up.
    row = db.get(PartnerInvitation, uuid.UUID(inv["id"]))
    row.reminded_at = datetime.now(UTC) - timedelta(days=8)
    db.flush()
    assert a.get("/admin/partners").json()["stale_invites"] == 1
    assert a.post("/admin/partner-invitations/remind-stale").json() == {"reminded": 1}
    assert a.get("/admin/partners").json()["stale_invites"] == 0

    cancelled = a.post(f"/admin/partners/{pid}/invitations/{inv['id']}/cancel").json()
    assert cancelled["status"] == "revoked" and cancelled["cancelled_at"]
    assert a.get(f"/admin/partners/{pid}").json()["status"] == "to_invite"
    assert len(a.get(f"/admin/partners/{pid}/invitations").json()) == 1


def test_story_every_partner_action_is_in_its_history_with_its_author(
    db, actor, make_city, make_user, grant_role
):
    """Chaque action sur un partenaire est journalisée avec son auteur nominatif et les valeurs
    avant / après, y compris une modification de profil faite par New Here."""
    _, _, a = _admin(db, actor, make_city, make_user, grant_role)
    pid = a.post("/admin/partners", {"name": "Café"}).json()["id"]
    a.put(f"/admin/partners/{pid}/type", {"type": "city_connector"})
    a.put(f"/admin/partners/{pid}/verified", {"verified": True})
    a.patch(f"/partner/profile/{pid}", {"description": "Le café du coin"})
    a.post(f"/admin/partners/{pid}/suspend", {})

    history = a.get(f"/admin/partners/{pid}/history").json()
    actions = [h["action"] for h in history]
    assert actions[0] == "partner_suspended"
    for expected in (
        "partner_created",
        "partner_type_changed",
        "partner_verified",
        "partner_profile_edited",
    ):
        assert expected in actions
    assert all(h["author_email"] == "nadia@newhere.io" for h in history)
    edit = next(h for h in history if h["action"] == "partner_profile_edited")
    assert edit["before"] == {"description": None}
    assert edit["after"] == {"description": "Le café du coin"}
    typed = next(h for h in history if h["action"] == "partner_type_changed")
    assert (typed["before"]["type"], typed["after"]["type"]) == ("partenaire", "city_connector")
    assert a.get(f"/admin/partners/{pid}").json()["verified_at"] is not None


def test_story_admin_must_pass_two_factor_before_acting(
    db, client, make_city, make_user, grant_role, monkeypatch
):
    """Un compte admin nominatif n'a ses droits qu'après la double authentification : sans code
    TOTP vérifié (session aal1), il est traité comme un simple membre et invité à s'enrôler."""
    from datetime import UTC, datetime, timedelta

    import jwt

    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "admin_mfa_required", True)
    city = make_city()
    admin = make_user("julien@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    member = make_user("membre@newhere.io", city_id=city.id)

    def headers(user, aal):
        now = datetime.now(UTC)
        claims = {
            "sub": str(user.auth_user_id),
            "email": user.email,
            "aal": aal,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        }
        return {"Authorization": f"Bearer {jwt.encode(claims, settings.jwt_secret, 'HS256')}"}

    aal1 = headers(admin, "aal1")
    me = client.get("/me", headers=aal1).json()
    assert me["mfa_required"] is True and "super_admin" not in me["roles"]
    assert client.get("/admin/partners", headers=aal1).status_code == 403

    aal2 = headers(admin, "aal2")
    me = client.get("/me", headers=aal2).json()
    assert me["mfa_required"] is False and "super_admin" in me["roles"]
    assert client.get("/admin/partners", headers=aal2).status_code == 200

    # A member is never asked for a second factor.
    assert client.get("/me", headers=headers(member, "aal1")).json()["mfa_required"] is False
