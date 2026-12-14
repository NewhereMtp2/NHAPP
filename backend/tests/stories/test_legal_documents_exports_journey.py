"""User stories — versioned CGU/CGV, partner PDFs, CSV/PDF exports (ADR-103).

Anchored on 08-acceptance-tests "Legal versions, partner documents, exports (ADR-103)".
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.legal import LegalAcceptance

pytestmark = pytest.mark.story


@pytest.fixture
def world(db, actor, signup, make_city, make_user, grant_role):
    seed_categories(db)
    city = make_city()
    admin_user = make_user(f"lg-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin_user, "super_admin")
    admin = actor(admin_user)
    body = {"name": "Rando Club", "city_id": str(city.id)}
    pid = admin.post("/admin/partners", body).json()["id"]
    token = admin.post(f"/admin/partners/{pid}/invite", {}).json()["token"]
    partner = signup(f"rando-{uuid.uuid4().hex[:6]}@exemple.fr")
    partner.post("/partner/invitations/accept", {"token": token})
    return {"admin": admin, "partner": partner, "pid": pid, "city": city}


def test_story_member_accepts_a_new_cgu_version_and_the_proof_is_kept(world, signup, db):
    """En tant que membre, quand New Here publie une nouvelle version des CGU à réaccepter, elle
    m'est présentée à ma prochaine visite ; mon acceptation est conservée avec sa version."""
    a = world["admin"]
    a.post(
        "/admin/legal",
        {"kind": "cgu", "title": "CGU", "url": "https://www.newhere.fr/cgu-v1.html"},
    )
    member = signup("reader@example.com")  # accepts v1 at sign-up
    assert member.get("/me").json()["pending_legal"] == []

    v2 = a.post(
        "/admin/legal",
        {
            "kind": "cgu",
            "title": "CGU",
            "url": "https://www.newhere.fr/cgu-v2.pdf",
            "summary": "Paiements versés directement aux partenaires.",
            "requires_reacceptance": True,
        },
    ).json()
    assert v2["version"] == 2

    pending = member.get("/me").json()["pending_legal"]
    assert [(p["kind"], p["version"]) for p in pending] == [("cgu", 2)]
    assert member.post("/legal/accept", {"document_ids": [v2["id"]]}).status_code == 204
    assert member.get("/me").json()["pending_legal"] == []

    current = {d["kind"]: d["version"] for d in member.get("/public/legal").json()}
    assert current["cgu"] == 2
    versions = a.get("/admin/legal").json()
    assert [v["version"] for v in versions if v["kind"] == "cgu"] == [2, 1]
    assert next(v for v in versions if v["version"] == 2)["acceptances"] == 1
    contexts = set(db.execute(select(LegalAcceptance.context)).scalars())
    assert {"signup", "reaccept"} <= contexts


def test_story_partner_adds_pdf_terms_and_an_event_specific_one(world, actor, make_user):
    """En tant que partenaire, j'ajoute mes CGV et mon droit à l'image en PDF ; un événement
    peut avoir ses propres CGV, qui remplacent alors les CGV standard sur cet événement."""
    p, pid = world["partner"], world["pid"]
    pdf = "https://s3.example/document/abc-cgv.pdf"
    assert (
        p.post(
            "/partner/documents",
            {"partner_id": pid, "kind": "cgv", "title": "CGV", "url": "https://x/doc.docx"},
        ).json()["code"]
        == "invalid_partner_document"
    )
    p.post("/partner/documents", {"partner_id": pid, "kind": "cgv", "title": "CGV", "url": pdf})
    p.post(
        "/partner/documents",
        {
            "partner_id": pid,
            "kind": "image_rights",
            "title": "Droit à l'image",
            "url": "https://s3.example/document/img.pdf",
        },
    )
    ev = p.post(
        "/events",
        {
            "title": "Rando nocturne",
            "partner_id": pid,
            "category_slugs": ["hikes"],
            "primary_category_slug": "hikes",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=9)).isoformat(),
            "status": "published",
        },
    ).json()
    p.post(
        "/partner/documents",
        {
            "partner_id": pid,
            "event_id": ev["id"],
            "kind": "cgv",
            "title": "CGV rando nocturne",
            "url": "https://s3.example/document/night.pdf",
        },
    )
    detail = world["admin"].get(f"/events/{ev['slug']}").json()
    assert [(d["kind"], d["title"]) for d in detail["documents"]] == [
        ("cgv", "CGV rando nocturne"),
        ("image_rights", "Droit à l'image"),
    ]
    assert len(p.get(f"/partner/documents?partner_id={pid}").json()) == 2  # the defaults

    stranger = actor(make_user("nosy@example.com", city_id=world["city"].id))
    assert stranger.get(f"/partner/documents?partner_id={pid}").status_code == 403


def test_story_admin_and_partner_export_their_data_as_csv_and_pdf(world, client):
    """En tant qu'admin j'exporte les membres et partenaires en CSV ou PDF ; en tant que
    partenaire, je n'exporte que mes propres données ; chaque export est tracé."""
    a, p, pid = world["admin"], world["partner"], world["pid"]
    csv = a._client.get("/exports/partners?format=csv", headers=a._headers)
    assert csv.status_code == 200 and csv.headers["content-type"].startswith("text/csv")
    text = csv.content.decode("utf-8-sig")
    assert text.splitlines()[0].startswith("Nom;Forme;TVA") and "Rando Club" in text

    pdf = a._client.get("/exports/members?format=pdf", headers=a._headers)
    assert pdf.content.startswith(b"%PDF-1.4") and pdf.content.rstrip().endswith(b"%%EOF")
    assert "attachment" in pdf.headers["content-disposition"]

    mine = p._client.get(f"/exports/events?format=csv&partner_id={pid}", headers=p._headers)
    assert mine.status_code == 200
    # A partner cannot run an admin export, nor another partner's.
    assert p.get("/exports/members").status_code == 403
    other = a.post("/admin/partners", {"name": "Autre", "city_id": str(world["city"].id)}).json()
    assert p.get(f"/exports/events?partner_id={other['id']}").status_code == 403
