"""User story — back-office recommendation curation (ADR-067): an admin computes affinity matches
per member (scored), then sends the selected ones; anti-spam blocks an immediate re-send."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _member(signup, email: str) -> uuid.UUID:
    m = signup(email)
    sub = m.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    m.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    m.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})
    return uuid.UUID(m.get("/me").json()["id"])


def test_story_admin_curates_and_sends_recommendations(
    db, client, signup, published_occurrence, make_city, make_user, grant_role, auth_headers
):
    """Admin : je calcule les events matchés par affinité pour chaque membre (avec score), je
    sélectionne ceux à envoyer, puis je les pousse par email ; un re-envoi immédiat est bloqué
    par l'anti-spam (ADR-067)."""
    key = {"X-Internal-Key": get_settings().internal_api_key}
    assert client.post("/internal/embeddings/run", headers=key).status_code == 200

    member_id = _member(signup, "curate-target@newhere.io")
    admin = make_user("curate-admin@newhere.io", city_id=make_city().id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)

    # Compute: the member shows up with scored, affinity-matched events.
    computed = client.post("/admin/recommendations/compute", headers=ah)
    assert computed.status_code == 200, computed.text
    row = next(r for r in computed.json() if r["user_id"] == str(member_id))
    assert "concert" in row["categories"]
    assert len(row["items"]) >= 1
    top = row["items"][0]
    assert "score" in top and not top["already_sent"]
    event_id = top["event_id"]

    # Send the selected pair → one email/notification, event_id stamped for anti-spam.
    sent = client.post(
        "/admin/recommendations/send",
        headers=ah,
        json={"pairs": [{"user_id": str(member_id), "event_id": event_id}]},
    )
    assert sent.status_code == 200 and sent.json()["sent"] == 1
    notif = db.execute(
        select(Notification).where(
            Notification.type == "event_recommendation", Notification.user_id == member_id
        )
    ).scalar_one()
    assert notif.payload["event_id"] == event_id

    # Re-send the same pair immediately → skipped by anti-spam, nothing re-sent.
    again = client.post(
        "/admin/recommendations/send",
        headers=ah,
        json={"pairs": [{"user_id": str(member_id), "event_id": event_id}]},
    )
    body = again.json()
    assert body["sent"] == 0
    assert body["skipped"][0]["reason"] == "recently_sent"
