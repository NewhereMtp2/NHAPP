"""User stories — paginated admin events list (ADR-064)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _event_body(city_id, title, *, partner_id=None):
    body = {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        "status": "published",
    }
    if partner_id is not None:
        body["partner_id"] = str(partner_id)
    return body


def test_story_admin_paginates_first_party_events(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers
):
    """Admin : la liste back-office est paginée (offset+total) et filtrable par provenance —
    `origin=internal` n'inclut que les events NewHere ; `origin=partner` isole ceux des partenaires
    (désormais visibles) ; sans filtre, tout apparaît."""
    seed_categories(db)
    city = make_city()
    admin = make_user("page-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    # 3 events NewHere (first-party) créés dans l'ordre e1, e2, e3 (e3 = le plus récent).
    for title in ("e1", "e2", "e3"):
        created = client.post("/events", headers=head, json=_event_body(city.id, title))
        assert created.status_code == 201

    # 1 event publié par un partenaire → NE doit PAS apparaître dans la liste first-party.
    partner_user = make_user("page-partner@newhere.io", city_id=city.id)
    partner = make_partner(city.id, partner_user)
    partner_event = client.post(
        "/events",
        headers=auth_headers(partner_user),
        json=_event_body(city.id, "partenaire", partner_id=partner.id),
    )
    assert partner_event.status_code == 201

    # origin=internal, page 1 : 2 items, total = 3 events NewHere, tous first-party.
    page1 = client.get(
        "/admin/events", headers=head, params={"origin": "internal", "limit": 2, "offset": 0}
    )
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 3
    assert body1["limit"] == 2 and body1["offset"] == 0
    assert len(body1["items"]) == 2
    assert all(e["publisher"]["is_first_party"] for e in body1["items"])

    # Page 2 : le reste (1 item), pas de débordement.
    page2 = client.get(
        "/admin/events", headers=head, params={"origin": "internal", "limit": 2, "offset": 2}
    )
    assert page2.status_code == 200
    body2 = page2.json()
    assert body2["total"] == 3
    assert len(body2["items"]) == 1

    # Les 2 pages couvrent exactement les 3 events NewHere, sans doublon et sans le partenaire.
    seen = [e["title"] for e in body1["items"] + body2["items"]]
    assert sorted(seen) == ["e1", "e2", "e3"]
    assert "partenaire" not in seen

    # origin=partner isole l'event partenaire (auparavant invisible en back-office).
    partners = client.get("/admin/events", headers=head, params={"origin": "partner"}).json()
    assert partners["total"] == 1
    assert partners["items"][0]["title"] == "partenaire"
    assert partners["items"][0]["publisher"]["is_first_party"] is False

    # Sans filtre : les 4 events (3 NewHere + 1 partenaire) remontent.
    all_events = client.get("/admin/events", headers=head).json()
    assert all_events["total"] == 4


def test_story_admin_events_requires_staff(client, db, make_city, make_user, auth_headers):
    """Un membre simple ne peut pas lister les events admin (403)."""
    seed_categories(db)
    city = make_city()
    member = make_user("page-member@newhere.io", city_id=city.id)
    grant = client.get("/admin/events", headers=auth_headers(member))
    assert grant.status_code == 403
