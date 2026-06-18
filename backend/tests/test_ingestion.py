from __future__ import annotations

from pathlib import Path

from sqlalchemy import func, select

from app.db.seed import seed_categories
from app.models.translation import ContentTranslation
from app.providers.scraper import get_adapter

INTERNAL = {"X-Internal-Key": "dev-internal-key"}
FIXTURE = str(Path(__file__).parent / "fixtures" / "sources" / "montpellier_demo.json")


def _candidate(**overrides):
    base = {
        "source_url": "https://src.test/e/1",
        "raw_title": "Raw Title",
        "title": "Atelier poterie",
        "description": "Un atelier convivial.",
        "city_slug": "montpellier",
        "category_slugs": ["art"],
        "start_at": "2026-08-01T18:00:00+00:00",
    }
    base.update(overrides)
    return base


def test_fixture_adapter_produces_candidates():
    candidates = get_adapter("fixture_scraper").fetch({"fixture_path": FIXTURE})
    assert len(candidates) == 2
    assert candidates[0].city_slug == "montpellier"
    assert "concert" in candidates[0].category_slugs


def test_opendatasoft_incremental_where_appends_date_floor():
    """min_date_field makes the fetch incremental: it ANDs a today-or-later floor onto `where`
    using ODSQL date-literal syntax, so past events are never re-fetched (ADR-036)."""
    from datetime import UTC, datetime

    from app.providers.scraper import OpendatasoftAdapter

    today = datetime.now(UTC).date().isoformat()
    where = OpendatasoftAdapter._build_where(
        {"where": 'commune="Montpellier"', "min_date_field": "date_debut"}
    )
    assert where == f"(commune=\"Montpellier\") and date_debut >= date'{today}'"

    # No floor configured -> the static where is passed through untouched.
    assert OpendatasoftAdapter._build_where({"where": 'commune="Montpellier"'}) == (
        'commune="Montpellier"'
    )
    # Floor alone (no static where) -> just the date clause.
    assert (
        OpendatasoftAdapter._build_where({"min_date_field": "date_debut"})
        == f"date_debut >= date'{today}'"
    )


def _paginating_httpx(records: list[dict], calls: list[dict]):
    """A fake httpx.get that serves `records` page-by-page using the request's offset/limit."""

    class _Resp:
        def __init__(self, results: list[dict]) -> None:
            self._results = results

        def raise_for_status(self) -> None: ...

        def json(self) -> dict:
            return {"results": self._results}

    def fake_get(url, params=None, timeout=None):  # noqa: ANN001
        params = params or {}
        calls.append(dict(params))
        offset, limit = params["offset"], params["limit"]
        return _Resp(records[offset : offset + limit])

    return fake_get


def test_opendatasoft_paginates_across_pages(monkeypatch):
    """The adapter paginates by offset (ODS caps limit at 100) and stops on the short last page,
    so it pulls *all* matching records — never a silent first-page cap (ADR-036)."""
    import httpx

    from app.providers.scraper import OpendatasoftAdapter

    records = [
        {"titre": f"Event {i}", "url": f"https://src.test/e/{i}", "date_debut": "2026-09-01"}
        for i in range(230)
    ]
    calls: list[dict] = []
    monkeypatch.setattr(httpx, "get", _paginating_httpx(records, calls))

    config = {
        "base_url": "https://data.laregion.fr",
        "dataset_id": "ds",
        "max_pages": None,  # no cap (staging/prod); independent of the dev env default
        "field_map": {"title": "titre", "source_url": "url", "start_at": "date_debut"},
    }
    candidates = OpendatasoftAdapter().fetch(config)

    assert len(candidates) == 230
    # 3 pages of 100/100/30 — the short last page ends the loop.
    assert [c["limit"] for c in calls] == [100, 100, 100]
    assert [c["offset"] for c in calls] == [0, 100, 200]


def test_opendatasoft_max_pages_caps_dev_runs(monkeypatch):
    """`max_pages` caps the number of paginated requests (dev default, ADR-036): we stop after N
    pages even if the source has more, so local test loops don't pull a whole history."""
    import httpx

    from app.providers.scraper import OpendatasoftAdapter

    records = [{"titre": f"E{i}", "url": f"u{i}", "date_debut": "2026-09-01"} for i in range(500)]
    calls: list[dict] = []
    monkeypatch.setattr(httpx, "get", _paginating_httpx(records, calls))

    candidates = OpendatasoftAdapter().fetch(
        {
            "base_url": "https://x",
            "dataset_id": "ds",
            "max_pages": 2,  # dev cap
            "field_map": {"title": "titre", "source_url": "url", "start_at": "date_debut"},
        }
    )
    assert len(candidates) == 200  # 2 full pages, then stop despite 300 more records
    assert [c["offset"] for c in calls] == [0, 100]


def test_opendatasoft_respects_max_records_ceiling(monkeypatch):
    """`max_records` is a hard safety ceiling: pagination stops once it's reached (ADR-036)."""
    import httpx

    from app.providers.scraper import OpendatasoftAdapter

    records = [{"titre": f"E{i}", "url": f"u{i}", "date_debut": "2026-09-01"} for i in range(500)]
    calls: list[dict] = []
    monkeypatch.setattr(httpx, "get", _paginating_httpx(records, calls))

    candidates = OpendatasoftAdapter().fetch(
        {
            "base_url": "https://x",
            "dataset_id": "ds",
            "max_records": 150,
            "field_map": {"title": "titre", "source_url": "url", "start_at": "date_debut"},
        }
    )
    assert len(candidates) == 150
    assert [c["limit"] for c in calls] == [100, 50]  # second page shrinks to fit the ceiling


def test_ingest_requires_internal_key(client, db, make_city):
    make_city()
    resp = client.post("/internal/scraped-events", json={"candidates": [_candidate()]})
    assert resp.status_code == 401


def test_ingest_validates_contract(client, db, make_city):
    make_city()
    ok = client.post(
        "/internal/scraped-events", headers=INTERNAL, json={"candidates": [_candidate()]}
    )
    assert ok.status_code == 200
    assert ok.json()[0]["review_status"] == "pending"

    # Missing required 'title' -> contract validation rejects it.
    bad = client.post(
        "/internal/scraped-events",
        headers=INTERNAL,
        json={"candidates": [{"source_url": "x", "raw_title": "x", "city_slug": "montpellier"}]},
    )
    assert bad.status_code == 422


def test_review_approve_publishes_and_translates(
    client, db, make_city, make_user, grant_role, auth_headers
):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)

    ingested = client.post(
        "/internal/scraped-events", headers=INTERNAL, json={"candidates": [_candidate()]}
    ).json()
    scraped_id = ingested[0]["id"]

    # Not public before approval: no published event with that slug yet.
    assert client.get("/public/events/atelier-poterie").status_code == 404

    queue = client.get("/admin/scraped-events", headers=ah)
    assert any(s["id"] == scraped_id for s in queue.json())

    approved = client.post(f"/admin/scraped-events/{scraped_id}/approve", headers=ah)
    assert approved.status_code == 200
    event = approved.json()
    assert event["status"] == "published"

    # Now public, and translations were generated for the non-source locales.
    assert client.get(f"/public/events/{event['slug']}").status_code == 200
    tx_count = db.execute(
        select(func.count())
        .select_from(ContentTranslation)
        .where(ContentTranslation.entity_id == event["id"])
    ).scalar_one()
    assert tx_count == 4  # title + description x (en, es)


def test_reject_scraped_event(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)
    ingested = client.post(
        "/internal/scraped-events", headers=INTERNAL, json={"candidates": [_candidate()]}
    ).json()
    scraped_id = ingested[0]["id"]
    rej = client.post(f"/admin/scraped-events/{scraped_id}/reject", headers=ah)
    assert rej.status_code == 200
    assert rej.json()["review_status"] == "rejected"


def test_dedup_flags_existing_title(client, db, make_city, make_user, grant_role, auth_headers):
    seed_categories(db)
    city = make_city()
    admin = make_user("admin@example.com", city_id=city.id)
    grant_role(admin, "super_admin")
    # Create a published event then ingest a candidate with the same title.
    client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Atelier poterie",
            "city_id": str(city.id),
            "category_slugs": ["art"],
            "primary_category_slug": "art",
            "recurrence_type": "none",
            "start_at": "2026-08-01T18:00:00+00:00",
            "status": "published",
        },
    )
    ingested = client.post(
        "/internal/scraped-events", headers=INTERNAL, json={"candidates": [_candidate()]}
    ).json()
    assert ingested[0]["duplicate_status"] == "duplicate_suggested"
    assert ingested[0]["similarity_score"] == 1.0
