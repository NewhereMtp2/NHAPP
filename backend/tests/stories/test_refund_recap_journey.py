"""User stories — the admin refund recap + the ticket email as proof (client feedback 2026-07-25).

Anchored on 08-acceptance-tests "Events and occurrences" (archive/cancel refunds) and
"Notifications": the person who has to issue the refunds gets the list in writing, per attendee,
and the buyer's confirmation email stands alone as a registration proof.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.db.seed import seed_categories
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _paid_event(client, headers, city_id, title="Concert payant"):
    return client.post(
        "/events",
        headers=headers,
        json={
            "title": title,
            "city_id": str(city_id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
        },
    ).json()


def _subscribed_buyer(signup, email):
    me = signup(email)
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    return me


def test_story_admin_gets_a_named_refund_recap_after_archiving(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Quand un événement payant est archivé, l'admin reçoit par email le récapitulatif nominatif
    des personnes à rembourser, avec le montant et un lien Stripe par paiement.

    Avant, seul un archivage *par un partenaire* déclenchait l'alerte, et celle-ci ne contenait
    qu'un bouton « ouvrir le back-office » : aucune liste, aucun lien."""
    seed_categories(db)
    city = make_city()
    admin = make_user("recap-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    ev = _paid_event(client, head, city.id, "Concert à rembourser")
    occ = ev["occurrences"][0]["id"]

    buyer = _subscribed_buyer(signup, "recap-buyer@newhere.io")
    order = buyer.post(f"/occurrences/{occ}/checkout", {}).json()
    buyer.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    # The admin archives it themselves — they must still get the recap in writing.
    assert client.post(f"/events/{ev['id']}/archive", headers=head).status_code == 200

    alerts = (
        db.execute(
            select(Notification).where(
                Notification.type == "newhere_refunds_needed",
                Notification.user_id == admin.id,
            )
        )
        .scalars()
        .all()
    )
    assert len(alerts) == 1
    payload = alerts[0].payload
    assert payload["event_title"] == "Concert à rembourser"
    assert payload["refund_count"] == 1
    line = payload["refunds"][0]
    assert line["email"] == "recap-buyer@newhere.io"
    assert "15" in line["amount"]  # 1500 cents, formatted
    # Stub mode has no payment intent → the line says so instead of linking nowhere.
    assert line["url"] is None and line["fallback"]


def test_story_cancelling_one_date_also_recaps_the_refunds(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Annuler une seule date rembourse comme un archivage — donc elle envoie le même récapitulatif
    à l'admin, sans quoi personne n'a la liste des remboursements à traiter."""
    seed_categories(db)
    city = make_city()
    admin = make_user("cancel-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    ev = _paid_event(client, head, city.id, "Date à annuler")
    occ = ev["occurrences"][0]["id"]

    buyer = _subscribed_buyer(signup, "cancel-buyer@newhere.io")
    order = buyer.post(f"/occurrences/{occ}/checkout", {}).json()
    buyer.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    cancelled = client.post(f"/occurrences/{occ}/cancel", headers=head)
    assert cancelled.status_code == 200, cancelled.text

    alerts = (
        db.execute(
            select(Notification).where(
                Notification.type == "newhere_refunds_needed",
                Notification.user_id == admin.id,
            )
        )
        .scalars()
        .all()
    )
    assert len(alerts) == 1
    assert alerts[0].payload["refunds"][0]["email"] == "cancel-buyer@newhere.io"


def test_story_ticket_email_is_a_self_contained_proof(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Le mail de confirmation porte le récapitulatif complet (nom, événement, date, lieu, montant,
    code d'entrée) : il n'existe pas d'écran « mon billet », donc l'email doit suffire à prouver
    l'inscription à l'entrée (retour client 2026-07-25)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("tkt-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    ev = client.post(
        "/events",
        headers=head,
        json={
            "title": "Concert avec justificatif",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 1500,
            "currency": "eur",
            "venue_name": "Le Rockstore",
            "address": "20 Rue de Verdun, Montpellier",
        },
    ).json()
    occ = ev["occurrences"][0]["id"]

    buyer = _subscribed_buyer(signup, "tkt-buyer@newhere.io")
    order = buyer.post(f"/occurrences/{occ}/checkout", {}).json()
    buyer.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})

    notif = (
        db.execute(select(Notification).where(Notification.type == "ticket_confirmation"))
        .scalars()
        .one()
    )
    payload = notif.payload
    assert payload["event_title"] == "Concert avec justificatif"
    assert payload["event_date"]
    assert "Le Rockstore" in payload["venue"]
    assert payload["amount"]
    # The entry code is kept — it is what the door scans — but presented as such, not as a
    # payment reference.
    assert payload["qr_code"].startswith("tkt_")


def test_story_admin_refunds_one_order_and_frees_the_seat(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """En tant qu'admin, je rembourse un billet d'un clic : l'argent est rendu via le prestataire,
    la place est libérée, et rembourser deux fois ne rembourse pas deux fois (ADR-088)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("refund-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    ev = _paid_event(client, head, city.id, "Concert remboursable")
    occ = ev["occurrences"][0]["id"]

    buyer = _subscribed_buyer(signup, "refund-buyer@newhere.io")
    order = buyer.post(f"/occurrences/{occ}/checkout", {}).json()
    buyer.post("/dev/stripe/complete", {"kind": "order", "id": order["order_id"]})
    assert any(r["occurrence_id"] == occ for r in buyer.get("/me/registrations").json())

    orders = client.get(f"/admin/events/{ev['id']}/orders", headers=head).json()
    assert len(orders) == 1 and orders[0]["status"] == "paid"

    refunded = client.post(
        f"/admin/orders/{orders[0]['order_id']}/refund",
        headers=head,
        json={"reason": "geste commercial"},
    )
    assert refunded.status_code == 200, refunded.text
    assert refunded.json()["status"] == "refunded"
    assert refunded.json()["refunded_at"] is not None

    # La place est rendue : l'inscription n'est plus dans les billets du membre.
    assert not any(r["occurrence_id"] == occ for r in buyer.get("/me/registrations").json())

    # Idempotent : un second clic ne redéclenche pas de remboursement.
    again = client.post(f"/admin/orders/{orders[0]['order_id']}/refund", headers=head)
    assert again.status_code == 200 and again.json()["status"] == "refunded"

    # Un partenaire ne rembourse pas : l'argent est sur le compte Stripe de NewHere.
    owner = make_user("refund-partner@acme.io", city_id=city.id)
    grant_role(owner, "partner_admin")
    assert (
        client.post(
            f"/admin/orders/{orders[0]['order_id']}/refund", headers=auth_headers(owner)
        ).status_code
        == 403
    )
