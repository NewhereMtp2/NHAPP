"""User stories — admin back-office : KPI, paiements, rencontres, membres, audit (ADR-055)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _subscribed_member(signup, email: str):
    me = signup(email)
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    return me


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
            "price_cents": 2000,
        },
    ).json()


def test_story_admin_dashboard_reflects_activity(
    client, published_occurrence, signup, make_user, grant_role, auth_headers, make_city
):
    """Admin : le tableau de bord remonte l'activité réelle (membres, abos, événements,
    inscriptions, offres) ; un admin scopé sur une autre ville ne voit pas ces chiffres."""
    occ = published_occurrence
    admin = make_user("bo-admin@newhere.io", city_id=occ.city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    member = _subscribed_member(signup, "bo-dash@newhere.io")
    member.post(f"/occurrences/{occ.id}/register", {"match_opt_in": False})

    offer = client.post(
        "/offers",
        headers=head,
        json={
            "title": "Café offert",
            "city_id": str(occ.city.id),
            "offer_type": "local_promotion",
            "status": "published",
        },
    ).json()
    assert member.post(f"/offers/{offer['id']}/redeem").status_code == 200

    d = client.get("/admin/dashboard", headers=head).json()
    assert d["members_total"] >= 1
    assert d["subs_active"] >= 1
    assert d["events_published"] >= 1
    assert d["registrations_total"] >= 1
    assert d["offers_published"] >= 1
    assert d["offer_redemptions_total"] >= 1

    lyon = make_city("lyon", "Lyon")
    other = make_user("bo-lyon@newhere.io", city_id=lyon.id)
    grant_role(other, "admin", city_id=lyon.id)
    d2 = client.get("/admin/dashboard", headers=auth_headers(other)).json()
    assert d2["events_published"] == 0
    assert d2["registrations_total"] == 0


def test_story_admin_payments_breakdown(
    client, db, make_city, make_user, grant_role, auth_headers, signup
):
    """Admin : je vois le revenu par événement (brut, billets, remboursés) — un billet payé puis
    une occurrence annulée passent en remboursé — et la liste des abonnements par membre."""
    seed_categories(db)
    city = make_city()
    admin = make_user("pay-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    detail = _paid_event(client, head, city.id)
    occ_id = detail["occurrences"][0]["id"]
    order_id = client.post(
        f"/public/occurrences/{occ_id}/checkout",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@example.com",
        },
    ).json()["order_id"]
    client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})

    ev = client.get("/admin/payments/events", headers=head).json()
    row = next(r for r in ev if r["occurrence_id"] == occ_id)
    assert row["gross_cents"] == 2000 and row["tickets_paid"] == 1 and row["tickets_refunded"] == 0

    client.post(f"/occurrences/{occ_id}/cancel", headers=head)
    row2 = next(
        r
        for r in client.get("/admin/payments/events", headers=head).json()
        if r["occurrence_id"] == occ_id
    )
    assert row2["tickets_refunded"] == 1
    assert row2["refunded_cents"] == 2000 and row2["net_cents"] == 0

    summary = client.get("/admin/payments/summary", headers=head).json()
    assert summary["orders_paid"] >= 1 and summary["gross_cents"] >= 2000
    assert summary["refunded_cents"] >= 2000

    _subscribed_member(signup, "pay-member@newhere.io")
    subs = client.get("/admin/payments/subscriptions", headers=head).json()
    assert any(s["email"] == "pay-member@newhere.io" for s in subs)


def test_story_admin_revenue_by_category_partner_and_month(
    client, db, make_city, make_user, make_partner, grant_role, auth_headers
):
    """Admin : je ventile le revenu billetterie par catégorie, par partenaire et par mois ; un
    remboursement est neté sans effacer ce qui a été encaissé (ADR-087)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("rev-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)
    owner = make_user("rev-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)

    concert = _paid_event(client, head, city.id, title="Concert compté")
    partner_ev = client.post(
        "/events",
        headers=head,
        json={
            "title": "Atelier partenaire",
            "city_id": str(city.id),
            "partner_id": str(partner.id),
            "category_slugs": ["tech"],
            "primary_category_slug": "tech",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=9)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 3000,
        },
    ).json()

    for ev in (concert, partner_ev):
        occ_id = ev["occurrences"][0]["id"]
        order_id = client.post(
            f"/public/occurrences/{occ_id}/checkout",
            json={
                "adult_confirmed": True,
                "terms_accepted": True,
                "name": "Guest",
                "email": f"guest-{occ_id[:8]}@example.com",
            },
        ).json()["order_id"]
        client.post("/dev/stripe/complete", json={"kind": "order", "id": order_id})

    def breakdown(dimension: str, extra: str = "") -> list[dict]:
        url = f"/admin/payments/breakdown?by={dimension}{extra}"
        return client.get(url, headers=head).json()

    by_cat = {r["key"]: r for r in breakdown("category")}
    assert by_cat["concert"]["net_cents"] == 2000
    assert by_cat["tech"]["net_cents"] == 3000
    # Classement par revenu : l'atelier tech passe devant.
    ordered = breakdown("category")
    assert ordered[0]["key"] == "tech"

    by_partner = {r["key"]: r for r in breakdown("partner")}
    assert by_partner[str(partner.id)]["net_cents"] == 3000
    assert by_partner["newhere"]["net_cents"] == 2000  # un événement sans partenaire = NewHere

    by_month = breakdown("month")
    assert len(by_month) == 1 and by_month[0]["net_cents"] == 5000
    month = by_month[0]["key"]
    assert len(month) == 7 and month[4] == "-"  # YYYY-MM

    # Un remboursement se déduit du net, sans effacer le brut.
    client.post(f"/occurrences/{concert['occurrences'][0]['id']}/cancel", headers=head)
    after = {r["key"]: r for r in breakdown("category")}
    assert after["concert"]["gross_cents"] == 2000
    assert after["concert"]["refunded_cents"] == 2000
    assert after["concert"]["net_cents"] == 0

    # Une fenêtre temporelle qui ne couvre rien renvoie une ventilation vide.
    future = quote((datetime.now(UTC) + timedelta(days=1)).isoformat())
    assert breakdown("month", f"&since={future}") == []


def test_story_admin_matching_observability(
    client, published_occurrence, signup, make_user, grant_role, auth_headers
):
    """Admin : l'observabilité des rencontres montre le funnel d'un événement
    (participants → intents → matches) et liste les matches typés entre membres."""
    occ = published_occurrence
    admin = make_user("match-admin@newhere.io", city_id=occ.city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    alice = _subscribed_member(signup, "mo-alice@newhere.io")
    bob = _subscribed_member(signup, "mo-bob@newhere.io")
    alice.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    bob.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    for m in (alice, bob):
        m.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})

    bob_pid = alice.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
    alice_pid = bob.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "friend"},
    )
    matched = bob.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "friend"},
    )
    assert matched.json()["matched"] is True

    occs = client.get("/admin/matching/occurrences", headers=head).json()
    row = next(r for r in occs if r["occurrence_id"] == occ.id)
    assert row["participants"] == 2 and row["intents"] == 2 and row["matches"] == 1

    matches = client.get("/admin/matching/matches", headers=head).json()
    # The admin sees each side's real choice AND the type members are shown (ADR-024).
    assert len(matches) >= 1
    assert matches[0]["type_a"] == "friend" and matches[0]["type_b"] == "friend"
    assert matches[0]["display_type"] == "friend"


def test_story_admin_matches_hide_the_real_type_on_a_mismatch(
    client, published_occurrence, signup, make_user, grant_role, auth_headers
):
    """Admin : un match de types différents (ex. pro + romantique) s'affiche « ami » côté admin,
    exactement comme pour les membres — le vrai choix de chacun n'est jamais exposé (ADR-024)."""
    occ = published_occurrence
    admin = make_user("mismatch-admin@newhere.io", city_id=occ.city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    alice = _subscribed_member(signup, "mm-alice@newhere.io")
    bob = _subscribed_member(signup, "mm-bob@newhere.io")
    for m in (alice, bob):
        m.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
        m.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})
    bob_pid = alice.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
    alice_pid = bob.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    # Alice → pro, Bob → romantique : réciproque mais désaccord de type.
    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "pro"},
    )
    bob.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "romantic"},
    )

    # Admin sees the real choices (pro / romantique) AND the members' displayed type ("ami").
    matches = client.get("/admin/matching/matches", headers=head).json()
    row = matches[0]
    assert {row["type_a"], row["type_b"]} == {"pro", "romantic"}
    assert row["display_type"] == "friend"

    # The activity feed shows the real pair annotated with what members see.
    activity = client.get("/admin/activity?types=match_formed", headers=head).json()
    formed = [a for a in activity if a["type"] == "match_formed"]
    assert formed and "→ ami" in formed[0]["summary"]
    assert formed[0]["meta"]["display_type"] == "friend"


def test_story_admin_sends_match_prompts_from_funnel(
    client, published_occurrence, signup, make_user, grant_role, auth_headers
):
    """Admin : depuis le funnel des rencontres il voit si les emails de matching sont partis, et
    les déclenche manuellement pour un événement (idempotent : un 2e envoi ne renvoie rien)."""
    occ = published_occurrence
    admin = make_user("prompt-admin@newhere.io", city_id=occ.city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    alice = _subscribed_member(signup, "pr-alice@newhere.io")
    bob = _subscribed_member(signup, "pr-bob@newhere.io")
    for m in (alice, bob):
        m.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
        m.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})

    def funnel_row():
        rows = client.get("/admin/matching/occurrences", headers=head).json()
        return next(r for r in rows if r["occurrence_id"] == occ.id)

    # Before sending: two matchable attendees, none prompted yet.
    before = funnel_row()
    assert before["matchable_attended"] == 2
    assert before["prompted"] == 0
    assert before["last_prompted_at"] is None
    assert isinstance(before["is_past"], bool)

    # Manual send from the funnel (reuses the ownership-scoped match-invites endpoint).
    sent = client.post(f"/occurrences/{occ.id}/match-invites", headers=head).json()
    assert sent["sent"] == 2

    after = funnel_row()
    assert after["prompted"] == 2
    assert after["last_prompted_at"] is not None

    # Idempotent: a second run prompts nobody (already stamped).
    again = client.post(f"/occurrences/{occ.id}/match-invites", headers=head).json()
    assert again["sent"] == 0


def test_story_admin_lists_members_and_audit(
    client, published_occurrence, signup, make_user, grant_role, auth_headers, make_city
):
    """Admin : je recherche un membre (scopé ville) et je lis le journal d'audit — l'annulation
    d'occurrence y figure avec son résumé de remboursements."""
    occ = published_occurrence
    admin = make_user("au-admin@newhere.io", city_id=occ.city.id)
    grant_role(admin, "super_admin")
    head = auth_headers(admin)

    member = _subscribed_member(signup, "au-member@newhere.io")
    member.post(f"/occurrences/{occ.id}/register", {"match_opt_in": False})
    client.post(f"/occurrences/{occ.id}/cancel", headers=head)

    audit = client.get("/admin/audit-logs", headers=head).json()
    assert any(a["action"] == "cancel_occurrence" for a in audit)

    found = client.get("/admin/users?q=au-member", headers=head).json()
    assert any(u["email"] == "au-member@newhere.io" for u in found)

    lyon = make_city("lyon", "Lyon")
    other = make_user("au-lyon@newhere.io", city_id=lyon.id)
    grant_role(other, "admin", city_id=lyon.id)
    scoped = client.get("/admin/users?q=au-member", headers=auth_headers(other)).json()
    assert all(u["email"] != "au-member@newhere.io" for u in scoped)
