"""Permission tests: tenant isolation (filter_by_city) and deny-by-default RBAC."""

from __future__ import annotations


def test_user_sees_only_own_city_partners(
    client, make_city, make_user, make_partner, auth_headers
) -> None:
    mtp = make_city("montpellier", "Montpellier")
    lyon = make_city("lyon", "Lyon")
    owner = make_user("owner@example.com", city_id=mtp.id)
    make_partner(mtp.id, owner)
    make_partner(lyon.id, owner)  # a partner in another city

    user = make_user("user@example.com", city_id=mtp.id)
    resp = client.get("/partners", headers=auth_headers(user))
    assert resp.status_code == 200
    cities = {p["city_id"] for p in resp.json()}
    assert cities == {str(mtp.id)}  # Lyon partner not leaked


def test_partner_detail_other_city_is_404(
    client, make_city, make_user, make_partner, auth_headers
) -> None:
    mtp = make_city("montpellier", "Montpellier")
    lyon = make_city("lyon", "Lyon")
    owner = make_user("owner@example.com", city_id=mtp.id)
    lyon_partner = make_partner(lyon.id, owner)

    user = make_user("user@example.com", city_id=mtp.id)
    resp = client.get(f"/partners/{lyon_partner.id}", headers=auth_headers(user))
    assert resp.status_code == 404


def test_super_admin_sees_all_cities(
    client, make_city, make_user, make_partner, grant_role, auth_headers
) -> None:
    mtp = make_city("montpellier", "Montpellier")
    lyon = make_city("lyon", "Lyon")
    owner = make_user("owner@example.com", city_id=mtp.id)
    make_partner(mtp.id, owner)
    make_partner(lyon.id, owner)

    su = make_user("su@example.com", city_id=mtp.id)
    grant_role(su, "super_admin")
    resp = client.get("/partners", headers=auth_headers(su))
    assert resp.status_code == 200
    assert len(resp.json()) == 2


def test_create_partner_denied_for_plain_user(client, make_city, make_user, auth_headers) -> None:
    mtp = make_city()
    user = make_user("user@example.com", city_id=mtp.id)
    resp = client.post(
        "/admin/partners",
        headers=auth_headers(user),
        json={"name": "Acme", "city_id": str(mtp.id)},
    )
    assert resp.status_code == 403
    assert resp.json()["code"] == "forbidden"


def test_create_partner_allowed_for_admin(
    client, make_city, make_user, grant_role, auth_headers
) -> None:
    mtp = make_city()
    admin = make_user("admin@example.com", city_id=mtp.id)
    grant_role(admin, "admin", city_id=mtp.id)
    resp = client.post(
        "/admin/partners",
        headers=auth_headers(admin),
        json={"name": "Acme", "city_id": str(mtp.id)},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Acme"


def test_scoped_admin_cannot_create_in_other_city(
    client, make_city, make_user, grant_role, auth_headers
) -> None:
    mtp = make_city("montpellier", "Montpellier")
    lyon = make_city("lyon", "Lyon")
    admin = make_user("admin@example.com", city_id=mtp.id)
    grant_role(admin, "admin", city_id=mtp.id)  # scoped to Montpellier only
    resp = client.post(
        "/admin/partners",
        headers=auth_headers(admin),
        json={"name": "Acme Lyon", "city_id": str(lyon.id)},
    )
    assert resp.status_code == 403
