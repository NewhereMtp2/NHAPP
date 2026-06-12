"""Promo creation + Stripe coupon mirroring (ADR-025)."""

from __future__ import annotations

from sqlalchemy import select

from app.core.errors import problem
from app.models.promo import PromoCode


def test_admin_creates_promo_mirrors_coupon(
    client, db, make_city, make_user, grant_role, auth_headers
):
    city = make_city()
    admin = make_user("promo-admin@ex.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = client.post(
        "/admin/promos",
        headers=auth_headers(admin),
        json={
            "code": "WELCOME10",
            "kind": "account_signup",
            "discount_type": "percent",
            "discount_value": 10,
        },
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "active"
    assert body["stripe_coupon_id"].startswith("co_stub_")  # mirrored (stub coupon)


def test_promo_mirror_failure_blocks_activation(
    client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    from app.services import promo as promo_svc

    class FailProvider:
        def create_coupon(self, **kwargs):
            raise problem("payment_provider_error", "stripe down")

    monkeypatch.setattr(promo_svc, "get_payment_provider", lambda: FailProvider())

    city = make_city()
    admin = make_user("promo-admin2@ex.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = client.post(
        "/admin/promos",
        headers=auth_headers(admin),
        json={
            "code": "NOPE",
            "kind": "account_signup",
            "discount_type": "percent",
            "discount_value": 10,
        },
    )
    assert resp.status_code == 502  # mirror failed
    # No ACTIVE promo with that code exists — activation was blocked.
    active = db.execute(
        select(PromoCode).where(PromoCode.code == "NOPE", PromoCode.status == "active")
    ).scalar_one_or_none()
    assert active is None


def test_amount_discount_promo_create(client, db, make_city, make_user, grant_role, auth_headers):
    city = make_city()
    admin = make_user("promo-admin3@ex.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = client.post(
        "/admin/promos",
        headers=auth_headers(admin),
        json={
            "code": "MINUS5",
            "kind": "event_payment",
            "discount_type": "amount",
            "discount_value": 500,
            "currency": "eur",
        },
    )
    assert resp.status_code == 201
    # amount discount without a currency is rejected.
    bad = client.post(
        "/admin/promos",
        headers=auth_headers(admin),
        json={
            "code": "BAD",
            "kind": "event_payment",
            "discount_type": "amount",
            "discount_value": 500,
        },
    )
    assert bad.status_code == 422
