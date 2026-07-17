from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.db.seed import seed_categories


def _create_event(client, headers, city_id, partner_id):
    body = {
        "title": "Soirée partenaire",
        "city_id": str(city_id),
        "partner_id": str(partner_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=3)).isoformat(),
        "status": "published",
    }
    return client.post("/events", headers=headers, json=body).json()


def test_owner_manage_view_and_manual_attendance(
    client, db, make_city, make_user, make_partner, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    owner = make_user("owner@ex.io", city_id=city.id)
    partner = make_partner(city.id, owner)  # owner = partner_admin of this partner
    detail = _create_event(client, auth_headers(owner), city.id, partner.id)
    # Partner content needs admin approval before members can register (ADR-072).
    admin = make_user("checkin-admin@ex.io", city_id=city.id)
    grant_role(admin, "super_admin")
    client.post(f"/admin/events/{detail['id']}/approve", headers=auth_headers(admin))
    occ = detail["occurrences"][0]["id"]

    attendee = make_user("att@ex.io", city_id=city.id)
    client.post(f"/occurrences/{occ}/register", headers=auth_headers(attendee))

    # Owner sees the QR + attendee list.
    mv = client.get(f"/occurrences/{occ}/manage", headers=auth_headers(owner))
    assert mv.status_code == 200
    body = mv.json()
    assert body["qr_svg"].startswith("data:image/svg+xml;base64,")
    assert body["checkin_url"].endswith(f"code={body['checkin_code']}")
    assert body["registered_count"] == 1
    reg_id = body["attendees"][0]["participant_id"]

    # Owner marks the attendee present.
    mk = client.post(
        f"/occurrences/{occ}/attendance",
        headers=auth_headers(owner),
        json={"participant_id": reg_id, "status": "attended"},
    )
    assert mk.status_code == 200
    assert mk.json()["attendance_status"] == "attended"
    assert mk.json()["checkin_method"] == "manual"


def test_admin_can_manage_any_event(
    client, db, make_city, make_user, make_partner, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    owner = make_user("owner@ex.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    occ = _create_event(client, auth_headers(owner), city.id, partner.id)["occurrences"][0]["id"]

    admin = make_user("admin@ex.io", city_id=city.id)
    grant_role(admin, "super_admin")
    assert client.get(f"/occurrences/{occ}/manage", headers=auth_headers(admin)).status_code == 200


def test_other_partner_cannot_manage(client, db, make_city, make_user, make_partner, auth_headers):
    seed_categories(db)
    city = make_city()
    owner_a = make_user("a@ex.io", city_id=city.id)
    partner_a = make_partner(city.id, owner_a)
    occ = _create_event(client, auth_headers(owner_a), city.id, partner_a.id)["occurrences"][0][
        "id"
    ]

    owner_b = make_user("b@ex.io", city_id=city.id)
    make_partner(city.id, owner_b)  # different org/partner
    resp = client.get(f"/occurrences/{occ}/manage", headers=auth_headers(owner_b))
    assert resp.status_code == 403


def test_plain_user_cannot_manage(client, db, make_city, make_user, make_partner, auth_headers):
    seed_categories(db)
    city = make_city()
    owner = make_user("owner@ex.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    occ = _create_event(client, auth_headers(owner), city.id, partner.id)["occurrences"][0]["id"]

    user = make_user("u@ex.io", city_id=city.id)
    assert client.get(f"/occurrences/{occ}/manage", headers=auth_headers(user)).status_code == 403
