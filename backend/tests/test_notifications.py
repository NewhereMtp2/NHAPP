from __future__ import annotations

from sqlalchemy import select

from app.models.notification import NotificationDelivery
from app.services.notifications import notify_recommendation, update_preferences


def test_notification_created_and_email_delivered(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id, locale="en")

    notif, delivery = notify_recommendation(db, user, "Jazz Night")
    assert notif.title == "Events picked for you"  # localized to en
    assert delivery is not None
    assert delivery.channel == "email"
    assert delivery.provider == "stub"
    assert delivery.payload["has_html"] is True  # MJML HTML was generated (ADR-040)

    # In-app list returns the notification.
    resp = client.get("/notifications", headers=auth_headers(user))
    assert resp.status_code == 200
    assert any(n["type"] == "event_recommendation" for n in resp.json())


def test_email_opt_out_respected(client, db, make_city, make_user):
    city = make_city()
    user = make_user("optout@example.com", city_id=city.id)
    update_preferences(db, user.id, {"email_enabled": False})

    notif, delivery = notify_recommendation(db, user, "Jazz Night")
    assert delivery is None  # opt-out: no delivery
    assert notif.status == "skipped"
    deliveries = (
        db.execute(
            select(NotificationDelivery).where(NotificationDelivery.notification_id == notif.id)
        )
        .scalars()
        .all()
    )
    assert deliveries == []


def test_patch_notification_preferences(client, db, make_city, make_user, auth_headers):
    city = make_city()
    user = make_user("u@example.com", city_id=city.id)
    resp = client.patch(
        "/notification-preferences",
        headers=auth_headers(user),
        json={"whatsapp_enabled": True, "email_enabled": False},
    )
    assert resp.status_code == 200
    assert resp.json()["whatsapp_enabled"] is True
    assert resp.json()["email_enabled"] is False


def test_send_pending_localized_body(client, db, make_city, make_user):
    city = make_city()
    user = make_user("fr@example.com", city_id=city.id, locale="fr")
    notif, _ = notify_recommendation(db, user, "Soirée Jazz")
    # The event title is interpolated and the body is the French variant.
    assert "Soirée Jazz" in notif.body
    assert "vous plaire" in notif.body  # FR-only phrasing (≠ the en/es bodies)
