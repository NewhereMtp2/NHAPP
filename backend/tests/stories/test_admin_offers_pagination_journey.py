"""User stories — paginated admin offers list (ADR-064)."""

from __future__ import annotations

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _offer_body(city_id, title, *, partner_id=None):
    body = {
        "title": title,
        "offer_type": "local_promotion",
        "status": "published",
    }
    if partner_id is not None:
        body["partner_id"] = str(partner_id)
    else:
        body["city_id"] = str(city_id)
    return body


def test_story_admin_paginates_first_party_offers(
    client, db, make_city, make_user, grant_role, make_partner, auth_headers
):
    """Admin : la liste back-office des offres NewHere est paginée (offset+total) et n'inclut
    que les offres first-party — une offre de partenaire en est exclue."""
    seed_categories(db)
    city = make_city()
    admin = make_user("offpage-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    for title in ("o1", "o2", "o3"):
        created = client.post("/offers", headers=head, json=_offer_body(city.id, title))
        assert created.status_code == 201

    partner_user = make_user("offpage-partner@newhere.io", city_id=city.id)
    partner = make_partner(city.id, partner_user)
    partner_offer = client.post(
        "/offers",
        headers=auth_headers(partner_user),
        json=_offer_body(city.id, "partenaire", partner_id=partner.id),
    )
    assert partner_offer.status_code == 201

    page1 = client.get(
        "/admin/offers", headers=head, params={"first_party": "true", "limit": 2, "offset": 0}
    )
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 3
    assert body1["limit"] == 2 and body1["offset"] == 0
    assert len(body1["items"]) == 2
    assert all(o["publisher"]["is_first_party"] for o in body1["items"])

    page2 = client.get(
        "/admin/offers", headers=head, params={"first_party": "true", "limit": 2, "offset": 2}
    )
    assert page2.status_code == 200
    body2 = page2.json()
    assert body2["total"] == 3 and len(body2["items"]) == 1

    seen = [o["title"] for o in body1["items"] + body2["items"]]
    assert sorted(seen) == ["o1", "o2", "o3"]
    assert "partenaire" not in seen


def test_story_admin_offers_requires_staff(client, db, make_city, make_user, auth_headers):
    """Un membre simple ne peut pas lister les offres admin (403)."""
    seed_categories(db)
    city = make_city()
    member = make_user("offpage-member@newhere.io", city_id=city.id)
    denied = client.get("/admin/offers", headers=auth_headers(member))
    assert denied.status_code == 403


def test_story_admin_filters_offers_by_active_or_archived(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : la liste des offres NewHere se filtre par cycle de vie — `status=active` exclut les
    archivées (onglet par défaut), `status=archived` ne montre qu'elles (ADR-073)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("offfilter-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    live = client.post("/offers", headers=head, json=_offer_body(city.id, "en cours")).json()
    gone = client.post("/offers", headers=head, json=_offer_body(city.id, "à archiver")).json()
    patched = client.patch(f"/offers/{gone['id']}", headers=head, json={"status": "archived"})
    assert patched.status_code == 200

    active = client.get(
        "/admin/offers", headers=head, params={"first_party": "true", "status": "active"}
    ).json()
    assert [o["id"] for o in active["items"]] == [live["id"]]

    archived = client.get(
        "/admin/offers", headers=head, params={"first_party": "true", "status": "archived"}
    ).json()
    assert [o["id"] for o in archived["items"]] == [gone["id"]]
