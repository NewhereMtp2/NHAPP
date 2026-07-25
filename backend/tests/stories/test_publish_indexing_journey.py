"""User stories — a published event is discoverable immediately (ADR-074).

Anchored to 08-acceptance-tests.md → "Qdrant indexing" (publish indexes synchronously) and
"Recommendations" (items carry the summary; the catalog pages via offset).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _subscribed_concert_member(signup, email: str):
    """A subscribed member who prefers `concert` — so recommend() takes the embedding path."""
    m = signup(email)
    sub = m.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    m.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    m.patch("/profile", {"city_slug": "montpellier", "preferred_category_slugs": ["concert"]})
    return m


def _reco_ids(member) -> set[str]:
    resp = member.get("/recommendations/events")
    assert resp.status_code == 200, resp.text
    return {i["event_id"] for i in resp.json()["items"]}


def test_story_admin_approved_event_is_recommendable_without_the_batch(
    db, actor, make_city, make_user, make_partner, grant_role, signup
):
    """Dès qu'un admin valide un événement partenaire, un membre au bon centre d'intérêt le voit
    dans ses recommandations immédiatement — sans passer par le worker d'embedding batch (ADR-074).

    C'était le bug : l'event publié restait absent de Qdrant jusqu'au cron, donc invisible."""
    seed_categories(db)
    city = make_city()
    owner = make_user("idx-owner@acme.io", city_id=city.id)
    partner = make_partner(city.id, owner)
    admin = make_user("idx-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    ev = (
        actor(owner)
        .post(
            "/events",
            {
                "title": "Concert partenaire à indexer",
                "city_id": str(city.id),
                "partner_id": str(partner.id),
                "category_slugs": ["concert"],
                "primary_category_slug": "concert",
                "recurrence_type": "none",
                "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
                "status": "published",  # a partner "publishing" = submit-for-review
            },
        )
        .json()
    )
    assert ev["status"] == "pending_review"

    member = _subscribed_concert_member(signup, "idx-member@newhere.io")
    # Pending → not yet a candidate.
    assert ev["id"] not in _reco_ids(member)

    # Approve — and crucially do NOT run POST /internal/embeddings/run.
    approved = actor(admin).post(f"/admin/events/{ev['id']}/approve")
    assert approved.status_code == 200 and approved.json()["status"] == "published"

    ids = _reco_ids(member)
    assert ev["id"] in ids  # indexed synchronously on approve → discoverable now


def test_story_recommendations_carry_the_event_summary(
    db, client, make_city, make_user, grant_role, auth_headers, signup
):
    """Chaque recommandation embarque le résumé complet de l'event, pour que Discover l'affiche sans
    recouper la liste catalogue paginée (ADR-074)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("sum-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    created = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Concert avec résumé",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
        },
    ).json()

    member = _subscribed_concert_member(signup, "sum-member@newhere.io")
    item = next(
        i
        for i in member.get("/recommendations/events").json()["items"]
        if i["event_id"] == created["id"]
    )
    assert item["summary"]["id"] == created["id"]
    assert item["summary"]["slug"] == created["slug"]
    assert item["summary"]["title"] == "Concert avec résumé"


def test_story_member_catalog_pages_beyond_the_first_page(
    db, client, make_city, make_user, grant_role, auth_headers, signup
):
    """Le catalogue membre (`GET /events`) se pagine via `offset` : le finder atteint les événements
    au-delà de la 1re page (ADR-074) — sans quoi les events partenaires, triés en fin, restaient
    hors d'atteinte derrière le plafond de la première page."""
    seed_categories(db)
    city = make_city()
    admin = make_user("pag-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    created_ids: list[str] = []
    for n in range(5):
        ev = client.post(
            "/events",
            headers=auth_headers(admin),
            json={
                "title": f"Événement catalogue {n}",
                "city_id": str(city.id),
                "category_slugs": ["concert"],
                "primary_category_slug": "concert",
                "recurrence_type": "none",
                "start_at": (datetime.now(UTC) + timedelta(days=n + 1)).isoformat(),
                "status": "published",
            },
        ).json()
        created_ids.append(ev["id"])

    member = signup("pag-member@newhere.io")
    sub = member.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    member.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    member.patch("/profile", {"city_slug": "montpellier"})

    page1 = member.get("/events?status=published&limit=2&offset=0").json()
    page2 = member.get("/events?status=published&limit=2&offset=2").json()
    assert len(page1) == 2 and len(page2) == 2
    # Distinct pages (no overlap) → paging actually advances through the catalog.
    ids1 = {e["id"] for e in page1}
    ids2 = {e["id"] for e in page2}
    assert ids1.isdisjoint(ids2)
    # Everything surfaced is one of ours (isolated test DB, city-scoped, published only).
    assert (ids1 | ids2).issubset(set(created_ids))
