from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.event import EventOccurrence


def _future(days: int = 7) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _create_event(client, headers, city_id, **overrides):
    body = {
        "title": overrides.pop("title", "Concert au parc"),
        "city_id": str(city_id),
        "category_slugs": ["concert", "outdoor"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": _future(),
        "status": "published",
        **overrides,
    }
    return client.post("/events", headers=headers, json=body)


def test_admin_creates_weekly_event_generates_occurrences(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    resp = _create_event(
        client,
        auth_headers(admin),
        city.id,
        recurrence_type="weekly",
        recurrence_until=(datetime.now(UTC) + timedelta(days=21)).isoformat(),
        start_at=(datetime.now(UTC) + timedelta(days=1)).isoformat(),
    )
    assert resp.status_code == 201, resp.text
    assert len(resp.json()["occurrences"]) == 3
    cats = resp.json()["categories"]
    assert sum(1 for c in cats if c["is_primary"]) == 1


def test_non_recurring_has_one_occurrence(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    resp = _create_event(client, auth_headers(admin), city.id)
    assert len(resp.json()["occurrences"]) == 1


def test_patch_event_updates_definition(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    event_id = _create_event(client, auth_headers(admin), city.id, title="Old title").json()["id"]

    resp = client.patch(
        f"/events/{event_id}",
        headers=auth_headers(admin),
        json={"title": "New title", "description": "Updated"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["title"] == "New title"
    assert body["description"] == "Updated"


def test_plain_user_cannot_create_event(client, db, make_city, make_user, auth_headers):
    seed_categories(db)
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = _create_event(client, auth_headers(user), city.id)
    assert resp.status_code == 403


def test_list_only_published_and_detail(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    _create_event(client, auth_headers(admin), city.id, title="Published one")
    _create_event(client, auth_headers(admin), city.id, title="Hidden draft", status="draft")

    user = make_user("u@example.com", city_id=city.id)
    listing = client.get("/events", headers=auth_headers(user))
    titles = [e["title"] for e in listing.json()]
    assert "Published one" in titles
    assert "Hidden draft" not in titles


def test_list_events_filters_by_is_free(client, db, make_city, make_user, grant_role, auth_headers):
    """GET /events?is_free=true|false filters the catalog by price (user.md 'Trouver')."""
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    h = auth_headers(admin)
    _create_event(client, h, city.id, title="Free gig", is_free=True)
    _create_event(
        client, h, city.id, title="Paid gig", is_free=False, price_cents=1500, currency="eur"
    )

    user = make_user("u@example.com", city_id=city.id)
    uh = auth_headers(user)
    free = [e["title"] for e in client.get("/events?is_free=true", headers=uh).json()]
    paid = [e["title"] for e in client.get("/events?is_free=false", headers=uh).json()]
    assert free == ["Free gig"]
    assert paid == ["Paid gig"]


def test_register_cancel_and_idempotent(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]

    user = make_user("u@example.com", city_id=city.id)
    h = auth_headers(user)
    r1 = client.post(f"/occurrences/{occ_id}/register", headers=h)
    assert r1.status_code == 200
    r2 = client.post(f"/occurrences/{occ_id}/register", headers=h)  # idempotent
    assert r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]

    cancel = client.post(f"/occurrences/{occ_id}/cancel-registration", headers=h)
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"


def test_sold_out_returns_409(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id, capacity=1).json()
    occ_id = detail["occurrences"][0]["id"]

    u1 = make_user("u1@example.com", city_id=city.id)
    u2 = make_user("u2@example.com", city_id=city.id)
    assert (
        client.post(f"/occurrences/{occ_id}/register", headers=auth_headers(u1)).status_code == 200
    )
    sold = client.post(f"/occurrences/{occ_id}/register", headers=auth_headers(u2))
    assert sold.status_code == 409
    assert sold.json()["code"] == "event_sold_out"


def test_self_checkin_qr_and_invalid_code(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]
    user = make_user("u@example.com", city_id=city.id)
    h = auth_headers(user)
    client.post(f"/occurrences/{occ_id}/register", headers=h)

    bad = client.post(f"/occurrences/{occ_id}/check-in", headers=h, json={"checkin_code": "nope"})
    assert bad.status_code == 409
    assert bad.json()["code"] == "invalid_checkin_code"

    code = db.execute(
        select(EventOccurrence.checkin_code).where(EventOccurrence.id == occ_id)
    ).scalar_one()
    ok = client.post(f"/occurrences/{occ_id}/check-in", headers=h, json={"checkin_code": code})
    assert ok.status_code == 200
    assert ok.json()["attendance_status"] == "attended"
    assert ok.json()["checkin_method"] == "qr"


def test_admin_manual_attendance(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "admin", city_id=city.id)
    detail = _create_event(client, auth_headers(admin), city.id).json()
    occ_id = detail["occurrences"][0]["id"]
    user = make_user("u@example.com", city_id=city.id)
    reg = client.post(f"/occurrences/{occ_id}/register", headers=auth_headers(user)).json()

    resp = client.post(
        f"/occurrences/{occ_id}/attendance",
        headers=auth_headers(admin),
        json={"participant_id": reg["id"], "status": "attended"},
    )
    assert resp.status_code == 200
    assert resp.json()["attendance_status"] == "attended"
    assert resp.json()["checkin_method"] == "manual"


def test_partner_can_create_for_own_org_only(
    client, db, make_city, make_user, make_partner, auth_headers
):
    seed_categories(db)
    city = make_city()
    pa = make_user("pa@example.com", city_id=city.id)
    partner = make_partner(city.id, pa)  # adds org membership → partner_admin role

    resp = _create_event(
        client, auth_headers(pa), city.id, partner_id=str(partner.id), title="Partner event"
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["partner_id"] == str(partner.id)


def test_partner_without_home_city_can_create_in_partner_city(
    client, db, make_city, make_user, make_partner, auth_headers
):
    # A GoTrue-onboarded partner has users.city_id = null; the partner's city governs.
    seed_categories(db)
    city = make_city()
    pa = make_user("pa@example.com", city_id=None, subscribed=False)
    partner = make_partner(city.id, pa)
    resp = _create_event(
        client, auth_headers(pa), city.id, partner_id=str(partner.id), title="No-home-city event"
    )
    assert resp.status_code == 201, resp.text
