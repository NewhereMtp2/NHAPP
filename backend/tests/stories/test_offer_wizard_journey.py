"""User stories — the offer wizard: one path for every kind of offer (ADR-102).

Anchored on 08-acceptance-tests "Offer wizard (ADR-102)".
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


@pytest.fixture
def world(db, actor, signup, make_city, make_user, grant_role):
    seed_categories(db)
    city = make_city()
    admin_user = make_user(f"wz-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin_user, "super_admin")
    admin = actor(admin_user)
    pid = admin.post(
        "/admin/partners", {"name": "Accueil et Langues", "city_id": str(city.id)}
    ).json()["id"]
    token = admin.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    partner = signup(f"asso-{uuid.uuid4().hex[:6]}@exemple.fr")
    partner.post("/partner/invitations/accept", {"token": token})
    partner.patch(
        f"/partner/profile/{pid}",
        {
            "address": "12 rue de l'Aiguillerie, Montpellier",
            "vat_regime": "franchise",
            "legal_form": "association",
        },
    )
    return {"admin": admin, "partner": partner, "pid": pid, "city": city}


def _day(days: int) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).date().isoformat()


def test_story_partner_creates_a_course_in_five_steps_and_resumes_on_another_device(world):
    """En tant que partenaire, je choisis « Atelier ou cours », mon brouillon s'enregistre sur le
    serveur et se retrouve ailleurs ; à l'envoi, le cours part en relecture avec ses séances."""
    p, pid = world["partner"], world["pid"]

    settings = p.get(f"/offer-wizard/settings?partner_id={pid}").json()
    assert settings["vat_regime"] == "franchise"  # from the profile (spec principle 2)
    assert settings["default_address"].startswith("12 rue")
    assert settings["commission_rate_pct"] == 10.0  # configuration, not a literal

    draft = p.post(
        "/offer-drafts", {"partner_id": pid, "state": {"type": "course", "step": 1}}
    ).json()
    state = {
        "type": "course",
        "title": "Café-conversation en français",
        "keywords": "français oral, débutants",
        "desc": p.post(
            "/offer-wizard/describe", {"kind": "course", "keywords": "français oral"}
        ).json(),
        "payment": "app",
        "price": "15",
        "tariffs": [
            {"name": "Prévente", "price": "10", "starts": "", "ends": _day(3)},
            {"name": "Last minute", "price": "18", "starts": _day(20), "ends": ""},
        ],
        "date": _day(10),
        "time": "18:30",
        "sessions": "3",
        "level": "Débutant",
        "course_language": "fr",
        "seats": "12",
        "category": "networking",
        "place": "12 rue de l'Aiguillerie, Montpellier",
        "step": 4,
    }
    assert state["desc"]["fr"] and state["desc"]["en"] and state["desc"]["es"]
    p.put(f"/offer-drafts/{draft['id']}", {"state": state})

    # Another device: the draft is listed and comes back whole.
    listed = p.get(f"/offer-drafts?partner_id={pid}").json()
    assert [d["id"] for d in listed] == [draft["id"]]
    assert p.get(f"/offer-drafts/{draft['id']}").json()["state"]["title"] == state["title"]

    # No attestation → nothing is published (spec §7).
    refused = p.post(f"/offer-drafts/{draft['id']}/submit").json()
    assert refused["code"] == "offer_draft_incomplete" and "attested" in refused["detail"]

    p.put(f"/offer-drafts/{draft['id']}", {"state": {**state, "attested": True}})
    sent = p.post(f"/offer-drafts/{draft['id']}/submit").json()
    assert sent["entity_type"] == "event" and sent["status"] == "pending_review"

    event = world["admin"].get(f"/events/{sent['slug']}").json()
    assert event["kind"] == "course" and event["payment_mode"] == "app"
    assert len(event["occurrences"]) == 3  # 3 weekly sessions
    assert event["details"]["level"] == "Débutant"
    assert [t["name"] for t in event["tariffs"]] == ["Prévente", "Last minute"]
    assert event["current_tariff_name"] == "Prévente"
    assert event["effective_price_cents"] == 1000  # the open tariff is what a buyer pays
    assert p.post(f"/offer-drafts/{draft['id']}/submit").json()["code"] == "draft_already_submitted"

    # « Dupliquer cette offre »: same content, « (copie) », dates emptied, attestation again.
    copy = p.post(f"/offer-drafts/{draft['id']}/duplicate").json()
    assert copy["state"]["title"].endswith("(copie)")
    assert copy["state"]["date"] == "" and copy["state"]["attested"] is False


def test_story_partner_offers_a_service_with_an_indicative_price_range(world):
    """En tant que partenaire, je propose un service payable sur place avec une fourchette de
    prix indicative ; il part en relecture avec ses modalités."""
    p, pid = world["partner"], world["pid"]
    draft = p.post(
        "/offer-drafts",
        {
            "partner_id": pid,
            "state": {
                "type": "service",
                "title": "Aide aux démarches CAF",
                "desc": {"fr": "Nous vous aidons pour votre dossier.", "en": "We help.", "es": ""},
                "payment": "onsite",
                "price": "40",
                "price_max": "80",
                "service_mode": "visio",
                "duration": "60",
                "attested": True,
            },
        },
    ).json()
    sent = p.post(f"/offer-drafts/{draft['id']}/submit").json()
    assert sent["entity_type"] == "offer" and sent["status"] == "pending_review"
    offer = world["admin"].get(f"/offers/{sent['id']}").json()
    assert (offer["price_cents"], offer["price_max_cents"]) == (4000, 8000)
    assert offer["kind"] == "service" and offer["payment_mode"] == "onsite"
    assert offer["details"] == {"mode": "visio", "duration_min": 60, "address": None}


def test_story_admin_uses_the_same_wizard_for_new_here_and_for_a_partner(world, signup):
    """En tant qu'admin, j'utilise le même parcours : une offre New Here ou pour le compte d'un
    partenaire est publiée directement ; un autre partenaire ne voit pas ces brouillons."""
    a, pid = world["admin"], world["pid"]
    deal = {
        "type": "deal",
        "title": "-10 % au Café des Arts",
        "discount": "-10 % sur l'addition",
        "valid_until": _day(60),
        "attested": True,
    }
    mine = a.post("/offer-drafts", {"state": deal}).json()  # no partner = New Here
    assert a.post(f"/offer-drafts/{mine['id']}/submit").json()["status"] == "published"

    for_partner = a.post("/offer-drafts", {"partner_id": pid, "state": deal}).json()
    assert a.post(f"/offer-drafts/{for_partner['id']}/submit").json()["status"] == "published"

    # A member cannot start a New Here draft; nobody else can read this partner's drafts.
    stranger = signup(f"stranger-{uuid.uuid4().hex[:6]}@example.com")
    assert stranger.post("/offer-drafts", {"state": deal}).json()["code"] == "partner_required"
    other = a.post("/offer-drafts", {"partner_id": pid, "state": {}}).json()
    assert stranger.get(f"/offer-drafts/{other['id']}").status_code == 404
