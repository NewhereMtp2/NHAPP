"""User stories — registration emails: full participant recap, organiser alert, D-1 recap
(ADR-101)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.notification import Notification
from app.providers.notifications import StubNotificationProvider

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}


class _Outbox(StubNotificationProvider):
    def __init__(self):
        self.sent: list[dict] = []

    def send(self, *, channel, to, title, body, html=None):
        self.sent.append({"to": to, "title": title, "html": html or ""})
        return super().send(channel=channel, to=to, title=title, body=body, html=html)


@pytest.fixture
def outbox(monkeypatch):
    box = _Outbox()
    for module in ("app.services.event_emails", "app.services.notifications"):
        monkeypatch.setattr(f"{module}.get_notification_provider", lambda: box)
    return box


def _partner_event(db, actor, make_city, make_user, grant_role, signup, starts_in):
    seed_categories(db)
    city = make_city()
    admin = make_user(f"ee-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    a = actor(admin)
    pid = a.post("/admin/partners", {"name": "Rando Club", "city_id": str(city.id)}).json()["id"]
    token = a.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    owner = signup(f"owner-{uuid.uuid4().hex[:6]}@rando.io")
    owner.post("/partner/invitations/accept", {"token": token})
    owner.patch(
        f"/partner/profile/{pid}",
        {
            "contact_email": "orga@rando.io",
            "contact_phone": "+33 6 12 34 56 78",
            "terms": "Chaussures de marche obligatoires.",
        },
    )
    ev = owner.post(
        "/events",
        {
            "title": "Rando du Pic Saint-Loup",
            "description": "Rendez-vous au parking du Pic, prévoir 2 L d'eau.",
            "partner_id": pid,
            "venue_name": "Parking du Pic",
            "address": "Route du Pic, 34270 Cazevieille",
            "category_slugs": ["hikes"],
            "primary_category_slug": "hikes",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + starts_in).isoformat(),
            "status": "published",  # clamped to pending_review (ADR-072)
        },
    ).json()
    a.post(f"/admin/events/{ev['id']}/approve")
    return ev["occurrences"][0]["id"], city


def test_story_member_gets_a_full_confirmation_and_the_organiser_is_alerted(
    db, client, actor, make_city, make_user, grant_role, signup, outbox
):
    """En tant que membre inscrit à un événement gratuit, je reçois un email avec QR code, code
    unique, heure, lieu exact, informations importantes, conditions et contact de l'organisateur ;
    l'organisateur reçoit un email avec les informations que j'ai saisies."""
    occ, city = _partner_event(
        db, actor, make_city, make_user, grant_role, signup, timedelta(days=5)
    )
    member = actor(make_user("walker@example.com", city_id=city.id))
    r = member.post(f"/occurrences/{occ}/register", {})
    assert r.status_code == 200, r.text

    notif = db.execute(
        select(Notification).where(Notification.type == "ticket_confirmation")
    ).scalar_one()
    p = notif.payload
    assert p["qr_code"].startswith("tkt_")
    assert p["qr_image_url"].endswith(f"/public/tickets/{p['qr_code']}/qr.png")
    assert p["venue"] == "Parking du Pic, Route du Pic, 34270 Cazevieille"
    assert "maps" in p["map_url"]
    assert p["important_info"].startswith("Rendez-vous au parking")
    assert p["conditions"] == "Chaussures de marche obligatoires."
    assert (p["organiser_name"], p["organiser_email"], p["organiser_phone"]) == (
        "Rando Club",
        "orga@rando.io",
        "+33 6 12 34 56 78",
    )

    alert = [m for m in outbox.sent if m["to"] == "orga@rando.io"]
    assert len(alert) == 1 and "Nouvelle inscription" in alert[0]["title"]
    assert "walker@example.com" in alert[0]["html"]

    # The QR image is a real PNG.
    png = client.get(f"/public/tickets/{p['qr_code']}/qr.png")
    assert png.status_code == 200 and png.content.startswith(b"\x89PNG")


def test_story_organiser_gets_the_list_of_registered_people_the_day_before(
    db, client, actor, make_city, make_user, grant_role, signup, outbox
):
    """En tant qu'organisateur, la veille de mon événement (24 h avant) je reçois une seule fois
    le récapitulatif des inscrits, avec leurs codes d'entrée."""
    occ, city = _partner_event(
        db, actor, make_city, make_user, grant_role, signup, timedelta(hours=20)
    )
    for email in ("a@example.com", "b@example.com"):
        actor(make_user(email, city_id=city.id)).post(f"/occurrences/{occ}/register", {})
    outbox.sent.clear()

    run = client.post("/internal/organiser-recaps/run", headers=_INTERNAL).json()
    assert run == {"organiser_recaps": 1}
    recap = outbox.sent[0]
    assert recap["to"] == "orga@rando.io" and "2 inscrit" in recap["title"]
    assert "a@example.com" in recap["html"] and "tkt_" in recap["html"]

    # Never twice.
    assert client.post("/internal/organiser-recaps/run", headers=_INTERNAL).json() == {
        "organiser_recaps": 0
    }
