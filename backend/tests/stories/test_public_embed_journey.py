"""User stories — the public embeddable lists (ADR-077, client feedback 2026-07-25).

Anchored on 08-acceptance-tests "Public / anonymous (iframe)": a visitor on the corporate site
browses upcoming events and the Services & Produits catalogue, paginated and filterable, with no
account and no session — and never sees anything unpublished.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def _event(client, headers, city_id, title, *, status="published", days=7, is_free=True, **extra):
    body = {
        "title": title,
        "city_id": str(city_id),
        "category_slugs": ["concert"],
        "primary_category_slug": "concert",
        "recurrence_type": "none",
        "start_at": (datetime.now(UTC) + timedelta(days=days)).isoformat(),
        "status": status,
        "is_free": is_free,
        **extra,
    }
    return client.post("/events", headers=headers, json=body).json()


def test_story_visitor_browses_upcoming_events_without_an_account(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que visiteur du site vitrine, je parcours les événements à venir dans l'iframe,
    page par page et sans compte — et je ne vois jamais un brouillon.

    Il n'existait aucune liste publique : seulement le détail d'un event par slug (ADR-017)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("embed-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    h = auth_headers(admin)

    for n in range(3):
        _event(client, h, city.id, f"Concert public {n}", days=n + 1)
    draft = _event(client, h, city.id, "Brouillon secret", status="draft")

    # No auth header at all — this is an anonymous visitor inside an iframe.
    page = client.get("/public/events?limit=2&offset=0")
    assert page.status_code == 200, page.text
    body = page.json()
    assert body["total"] == 3 and len(body["items"]) == 2
    titles = {i["title"] for i in body["items"]}
    assert draft["title"] not in titles

    second = client.get("/public/events?limit=2&offset=2").json()
    assert len(second["items"]) == 1
    # Paging actually advances — no overlap between the two pages.
    assert titles.isdisjoint({i["title"] for i in second["items"]})


def test_story_visitor_filters_the_public_event_list(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Le petit moteur de filtrage de l'iframe : par catégorie, par gratuit/payant, par mot-clé."""
    seed_categories(db)
    city = make_city()
    admin = make_user("filter-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    h = auth_headers(admin)

    _event(client, h, city.id, "Concert gratuit au parc")
    _event(
        client,
        h,
        city.id,
        "Concert payant au Rockstore",
        is_free=False,
        price_cents=1500,
        currency="eur",
        member_discount_pct=20,
    )

    free_only = client.get("/public/events?is_free=true").json()
    assert [i["title"] for i in free_only["items"]] == ["Concert gratuit au parc"]

    searched = client.get("/public/events?q=rockstore").json()
    assert searched["total"] == 1
    card = searched["items"][0]
    # The facial price AND the member discount travel to the embed (ADR-075): a non-member has
    # to be able to see what a membership would save them.
    assert card["price_cents"] == 1500
    assert card["member_discount_pct"] == 20

    by_category = client.get("/public/events?category=concert").json()
    assert by_category["total"] == 2
    assert client.get("/public/events?category=atelier").json()["total"] == 0

    # The filter vocabulary is reachable without a session too, else the embed can't render it.
    cats = client.get("/public/categories")
    assert cats.status_code == 200
    assert any(c["slug"] == "concert" for c in cats.json())


def test_story_visitor_browses_the_public_offer_catalogue(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que visiteur, je parcours les Services & Produits publiés dans une seconde iframe,
    avec le prix public barré par la réduction abonné·es — l'argument d'adhésion."""
    seed_categories(db)
    city = make_city()
    admin = make_user("offer-embed@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    h = auth_headers(admin)

    published = client.post(
        "/offers",
        headers=h,
        json={
            "city_id": str(city.id),
            "title": "Massage 60 min",
            "offer_type": "local_promotion",
            "price_cents": 8000,
            "discount_pct": 25,
            "status": "published",
        },
    ).json()
    client.post(
        "/offers",
        headers=h,
        json={
            "city_id": str(city.id),
            "title": "Brouillon interne",
            "offer_type": "local_promotion",
            "status": "draft",
        },
    )

    page = client.get("/public/offers")
    assert page.status_code == 200, page.text
    body = page.json()
    assert body["total"] == 1
    card = body["items"][0]
    assert card["id"] == published["id"]
    assert card["price_cents"] == 8000 and card["discount_pct"] == 25
    assert card["publisher_name"] == "NewHere"

    # Same small filter engine as the events list.
    assert client.get("/public/offers?q=massage").json()["total"] == 1
    assert client.get("/public/offers?q=introuvable").json()["total"] == 0
    assert client.get("/public/offers?offer_type=affiliate_link").json()["total"] == 0


def test_story_public_lists_cannot_be_used_to_dump_the_catalogue(client, db):
    """La surface publique reste bornée : une page démesurée est refusée plutôt que servie."""
    assert client.get("/public/events?limit=500").status_code == 422
    assert client.get("/public/offers?limit=500").status_code == 422


def test_story_visitor_sees_events_in_date_order_and_in_their_language(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """En tant que visiteur, les événements de l'iframe sont classés du plus proche au plus
    lointain, et s'affichent dans la langue choisie sur le site (repli sur le texte source)."""
    from sqlalchemy import select

    from app.models.event import Event
    from app.models.translation import ContentTranslation

    seed_categories(db)
    city = make_city()
    admin = make_user("order-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    h = auth_headers(admin)
    # Created in reverse date order: the list must not follow creation order.
    _event(client, h, city.id, "Dans dix jours", days=10)
    _event(client, h, city.id, "Dans cinq jours", days=5)
    _event(client, h, city.id, "Demain", days=1)

    titles = [i["title"] for i in client.get("/public/events").json()["items"]]
    assert titles == ["Demain", "Dans cinq jours", "Dans dix jours"]

    tomorrow = db.execute(select(Event).where(Event.title == "Demain")).scalar_one()
    # Translations are generated at creation (ADR-022); pin the English title of « Demain ».
    row = db.execute(
        select(ContentTranslation).where(
            ContentTranslation.entity_type == "event",
            ContentTranslation.entity_id == tomorrow.id,
            ContentTranslation.field == "title",
            ContentTranslation.locale == "en",
        )
    ).scalar_one()
    row.text, row.status = "Tomorrow", "done"
    db.flush()

    english = client.get("/public/events?lang=en").json()["items"]
    assert english[0]["title"] == "Tomorrow"  # same date order, English text
    assert [i["slug"] for i in english] == [
        i["slug"] for i in client.get("/public/events").json()["items"]
    ]
    assert client.get(f"/public/events/{tomorrow.slug}?lang=en").json()["title"] == "Tomorrow"
    assert client.get("/public/events?lang=fr").json()["items"][0]["title"] == "Demain"
    assert client.get("/public/events?lang=de").status_code == 422
