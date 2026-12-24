from __future__ import annotations


def _make_partner(client, admin_h, city_id) -> str:
    resp = client.post(
        "/admin/partners",
        headers=admin_h,
        json={"name": "Acme Events", "city_id": str(city_id)},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def test_admin_create_and_invite_then_accept(
    client, db, make_city, make_user, grant_role, auth_headers
):
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    admin_h = auth_headers(admin)

    partner_id = _make_partner(client, admin_h, city.id)

    # Open-link invite (no email).
    inv = client.post(f"/admin/partners/{partner_id}/invite", headers=admin_h, json={})
    assert inv.status_code == 200
    token = inv.json()["token"]
    assert inv.json()["status"] == "pending"
    assert inv.json()["emailed"] is False
    assert "/partner/accept?token=" in inv.json()["url"]

    invitee = make_user("invitee@example.com", city_id=city.id)
    h = auth_headers(invitee)

    # Invitation info is public (no auth) so the accept page can show context pre-signup.
    info = client.get(f"/partner/invitations/{token}")
    assert info.status_code == 200
    assert info.json()["partner_name"] == "Acme Events"
    assert info.json()["expired"] is False

    accepted = client.post("/partner/invitations/accept", headers=h, json={"token": token})
    assert accepted.status_code == 200
    assert accepted.json()["id"] == partner_id

    # The invitee now manages the partner + has the partner role.
    ctx = client.get("/partner/context", headers=h)
    assert any(p["id"] == partner_id for p in ctx.json())
    me = client.get("/me", headers=h)
    assert "partner_admin" in me.json()["roles"]

    # Admin sees the joined member under the partner (and no pending invite left), and the
    # partner is flagged as having an account now that the invitation is finalized.
    overview = client.get("/admin/partners", headers=admin_h).json()["items"]
    row = next(p for p in overview if p["id"] == partner_id)
    assert any(m["email"] == "invitee@example.com" for m in row["members"])
    assert row["pending_invites"] == 0
    assert row["account_created"] is True

    # Admin can search partners by the member's email…
    by_email = client.get("/admin/partners?q=invitee@example.com", headers=admin_h).json()["items"]
    assert [p["id"] for p in by_email] == [partner_id]
    # …and a non-matching query returns nothing.
    assert client.get("/admin/partners?q=zzz-no-match", headers=admin_h).json()["items"] == []


def test_accept_twice_is_rejected(client, db, make_city, make_user, grant_role, auth_headers):
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    admin_h = auth_headers(admin)
    partner_id = _make_partner(client, admin_h, city.id)
    token = client.post(f"/admin/partners/{partner_id}/invite", headers=admin_h, json={}).json()[
        "token"
    ]
    invitee = make_user("invitee@example.com", city_id=city.id)
    h = auth_headers(invitee)
    assert (
        client.post("/partner/invitations/accept", headers=h, json={"token": token}).status_code
        == 200
    )
    again = client.post("/partner/invitations/accept", headers=h, json={"token": token})
    assert again.status_code == 409
    assert again.json()["code"] == "invite_not_pending"


def test_email_bound_invite_rejects_other_email(
    client, db, make_city, make_user, grant_role, auth_headers
):
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    admin_h = auth_headers(admin)
    partner_id = _make_partner(client, admin_h, city.id)

    inv = client.post(
        f"/admin/partners/{partner_id}/invite",
        headers=admin_h,
        json={"email": "wanted@example.com"},
    )
    assert inv.status_code == 200
    assert inv.json()["email"] == "wanted@example.com"  # bound to that email
    assert inv.json()["emailed"] is False  # stub transport in tests doesn't deliver
    token = inv.json()["token"]

    other = make_user("someone-else@example.com", city_id=city.id)
    resp = client.post(
        "/partner/invitations/accept", headers=auth_headers(other), json={"token": token}
    )
    assert resp.status_code == 403
    assert resp.json()["code"] == "invite_email_mismatch"


def test_plain_user_cannot_create_or_invite(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    h = auth_headers(user)
    assert (
        client.post(
            "/admin/partners", headers=h, json={"name": "X", "city_id": str(city.id)}
        ).status_code
        == 403
    )
