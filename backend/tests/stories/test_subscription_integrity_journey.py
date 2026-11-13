"""User stories — one live subscription per account, and a status that tells the truth (ADR-081).

Anchored to 08-acceptance-tests.md → "Payments".

The 2026-08-17 audit read /admin/payments and found members with two "active" subscriptions at
once, and periods that ended weeks ago still labelled "active". The first is a double-billing
risk on real Stripe; the second is a display lying to whoever is trying to run the beta.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.models.subscription import Subscription

# These tests exercise the ADR-016 paywall itself, which the beta free tier lifts (ADR-090).
pytestmark = [pytest.mark.story, pytest.mark.usefixtures("paywall")]


def _subscribe(member, plan: str = "monthly"):
    sub = member.post("/billing/create-subscription-checkout", {"plan": plan}).json()
    member.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    return sub


def test_story_member_cannot_open_a_second_subscription_while_one_runs(signup):
    """En tant que membre déjà abonné, je ne peux pas ouvrir un second abonnement : la plateforme
    refuse le checkout au lieu de me facturer deux fois (ADR-081)."""
    member = signup("double-billing@newhere.io")
    _subscribe(member)

    again = member.post("/billing/create-subscription-checkout", {"plan": "semiannual"})
    assert again.status_code == 409
    assert again.json()["code"] == "subscription_already_active"


def test_story_member_who_cancelled_resumes_instead_of_paying_twice(db, signup):
    """En tant que membre qui a annulé puis changé d'avis, je réactive mon abonnement en cours
    au lieu d'en souscrire un second — c'était le chemin qui menait à la double facturation."""
    member = signup("resume-me@newhere.io")
    _subscribe(member)

    cancelled = member.post("/account/cancel-subscription").json()
    assert cancelled["cancel_at_period_end"] is True
    assert cancelled["is_active"] is True  # accès conservé jusqu'à la fin de période (ADR-059)

    # Se réabonner est refusé, et le message oriente vers la réactivation.
    blocked = member.post("/billing/create-subscription-checkout", {"plan": "monthly"})
    assert blocked.status_code == 409
    assert "Resume" in blocked.json()["detail"]

    resumed = member.post("/account/resume-subscription").json()
    assert resumed["cancel_at_period_end"] is False
    assert resumed["is_active"] is True

    # Idempotent, et un seul abonnement existe toujours en base.
    assert member.post("/account/resume-subscription").status_code == 200
    me_id = member.get("/me").json()["id"]
    rows = db.query(Subscription).filter_by(user_id=me_id).all()
    assert len(rows) == 1


def test_story_admin_never_sees_active_next_to_a_past_date(
    db, actor, client, make_city, make_user, grant_role, signup
):
    """En tant qu'admin, un abonnement dont la période est écoulée s'affiche « expiré », jamais
    « actif » à côté d'une date passée — et le balayage quotidien clôt la ligne (ADR-081)."""
    city = make_city()
    admin = make_user("subs-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    member = signup("lapsed@newhere.io")
    _subscribe(member)
    member.patch("/profile", {"city_slug": "montpellier"})
    me_id = member.get("/me").json()["id"]

    # La période s'achève dans le passé, sans que rien n'ait balayé la ligne.
    sub = db.query(Subscription).filter_by(user_id=me_id).one()
    sub.current_period_end = datetime.now(UTC) - timedelta(days=3)
    db.commit()

    row = next(
        r for r in actor(admin).get("/admin/payments/subscriptions").json() if r["user_id"] == me_id
    )
    assert row["status"] == "expired"  # état effectif
    assert row["stored_status"] == "active"  # colonne pas encore balayée

    # L'accès est déjà coupé côté membre (le gate lit la période, pas la colonne).
    assert member.get("/events").status_code == 402

    # Le balayage clôt la ligne, et il est idempotent.
    key = {"X-Internal-Key": get_settings().internal_api_key}
    swept = client.post("/internal/subscriptions/lapse", headers=key)
    assert swept.status_code == 200 and swept.json()["lapsed"] >= 1
    assert client.post("/internal/subscriptions/lapse", headers=key).json()["lapsed"] == 0

    db.expire_all()
    assert db.query(Subscription).filter_by(user_id=me_id).one().status == "canceled"

    # Une fois clôturé, se réabonner redevient possible.
    assert (
        member.post("/billing/create-subscription-checkout", {"plan": "monthly"}).status_code == 200
    )


def test_story_admin_sees_a_pending_cancellation_as_such(
    db, actor, make_city, make_user, grant_role, signup
):
    """Un abonnement annulé en fin de période s'affiche « cancelling », pas « actif » : sans ça
    le scénario de démo « résiliation en cours » était invisible en back-office (ADR-081)."""
    city = make_city()
    admin = make_user("cancel-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    member = signup("cancelling@newhere.io")
    _subscribe(member)
    member.patch("/profile", {"city_slug": "montpellier"})
    member.post("/account/cancel-subscription")
    me_id = member.get("/me").json()["id"]

    row = next(
        r for r in actor(admin).get("/admin/payments/subscriptions").json() if r["user_id"] == me_id
    )
    assert row["status"] == "cancelling"
    assert row["cancel_at_period_end"] is True
