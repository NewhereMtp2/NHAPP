"""User stories — run an ingestion source end-to-end into the admin review queue (ADR-036/054)."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.seed import seed_categories
from app.models.embedding import IndexedEntity
from app.models.event import Event
from app.models.source import ScrapedEvent, Source

pytestmark = pytest.mark.story

_INTERNAL = {"X-Internal-Key": get_settings().internal_api_key}
_FIXTURE = Path(__file__).parents[1] / "fixtures" / "sources" / "occitanie_sample.json"


class _Resp:
    def __init__(self, payload: dict) -> None:
        self._payload = payload

    def raise_for_status(self) -> None: ...

    def json(self) -> dict:
        return self._payload


def test_story_admin_sees_ingested_opendatasoft_events(
    client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Admin : une source API (Opendatasoft) est lancée → ses événements sont catégorisés (LLM),
    dédupliqués et déposés dans la file de modération que je vois dans le back-office."""
    seed_categories(db)
    city = make_city()
    admin = make_user("ingest-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    source = Source(
        name="Occitanie test",
        type="api",
        adapter_key="opendatasoft",
        city_id=city.id,
        config={
            "base_url": "https://data.laregion.fr",
            "dataset_id": "agendas-participatif-des-sorties-en-occitanie",
            "city_slug": city.slug,
            "field_map": {
                "title": "titre",
                "description": "description",
                "source_url": "url",
                "start_at": "date_debut",
                "venue_name": "commune",
                "address": "adresse",
            },
        },
    )
    db.add(source)
    db.flush()

    payload = json.loads(_FIXTURE.read_text(encoding="utf-8"))
    # The adapter fetches over the network; replay the captured sample instead (no live call).
    monkeypatch.setattr(httpx, "get", lambda *a, **k: _Resp(payload))

    run = client.post(f"/internal/sources/{source.id}/run", headers=_INTERNAL)
    assert run.status_code == 200
    assert len(run.json()) == len(payload["results"]) >= 1

    # The admin review queue (back-office) now lists the ingested candidates, all pending.
    queue = client.get("/admin/scraped-events", headers=auth_headers(admin))
    assert queue.status_code == 200
    titles = [r["raw_title"] for r in queue.json()]
    assert "Le Concert de la Loge" in titles
    assert all(r["review_status"] == "pending" for r in queue.json())

    # Categorization landed against the controlled taxonomy (stub matches the word "concert").
    concert = db.execute(
        select(ScrapedEvent).where(ScrapedEvent.raw_title == "Le Concert de la Loge")
    ).scalar_one()
    assert "concert" in concert.extracted_json["category_slugs"]
    assert "tags" in concert.extracted_json  # free-form interest tags plumbed through (ADR-019)

    # Approving indexes the new event into Qdrant immediately (ADR-006) — an IndexedEntity row
    # is its "indexed" flag — and carries the interest tags onto the event.
    approve = client.post(
        f"/admin/scraped-events/{concert.id}/approve", headers=auth_headers(admin)
    )
    assert approve.status_code == 200
    event_id = approve.json()["id"]
    indexed = db.execute(
        select(IndexedEntity).where(
            IndexedEntity.entity_type == "event", IndexedEntity.entity_id == event_id
        )
    ).scalar_one_or_none()
    assert indexed is not None  # immediately indexed at approval
    event = db.get(Event, event_id)
    assert event is not None and isinstance(event.tags, list)


def test_story_rerunning_a_source_is_idempotent(
    client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Admin : relancer une source déjà ingérée ne recrée pas de doublons dans la file — les
    candidats déjà vus (même source_url) sont ignorés, donc le cron peut boucler (ADR-036)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("ingest-idem@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    source = Source(
        name="Occitanie idempotence",
        type="api",
        adapter_key="opendatasoft",
        city_id=city.id,
        config={
            "base_url": "https://data.laregion.fr",
            "dataset_id": "agendas-participatif-des-sorties-en-occitanie",
            "city_slug": city.slug,
            "field_map": {
                "title": "titre",
                "description": "description",
                "source_url": "url",
                "start_at": "date_debut",
                "venue_name": "commune",
                "address": "adresse",
            },
        },
    )
    db.add(source)
    db.flush()

    payload = json.loads(_FIXTURE.read_text(encoding="utf-8"))
    monkeypatch.setattr(httpx, "get", lambda *a, **k: _Resp(payload))

    first = client.post(f"/internal/sources/{source.id}/run", headers=_INTERNAL)
    assert first.status_code == 200 and len(first.json()) == len(payload["results"])

    # Same source, same records: the second run finds them already ingested and creates nothing.
    second = client.post(f"/internal/sources/{source.id}/run", headers=_INTERNAL)
    assert second.status_code == 200 and second.json() == []

    # The queue still holds exactly one row per source record — no duplicates accumulated.
    total = (
        db.execute(select(ScrapedEvent).where(ScrapedEvent.source_id == source.id)).scalars().all()
    )
    assert len(total) == len(payload["results"])


def test_story_admin_sees_configured_sources(
    client, db, make_city, make_user, grant_role, auth_headers, monkeypatch
):
    """Admin : je vois dans le back-office la liste des sources d'ingestion configurées, avec leur
    statut, leur planification et le nombre d'événements scrappés (ADR-036)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("sources-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    source = Source(
        name="Occitanie — Agenda",
        type="api",
        adapter_key="opendatasoft",
        city_id=city.id,
        schedule="0 7 * * *",
        config={
            "base_url": "https://data.laregion.fr",
            "dataset_id": "agendas-participatif-des-sorties-en-occitanie",
            "where": 'commune="Montpellier"',
            "city_slug": city.slug,
            "field_map": {
                "title": "titre",
                "description": "description",
                "source_url": "url",
                "start_at": "date_debut",
                "venue_name": "commune",
                "address": "adresse",
            },
        },
    )
    db.add(source)
    db.flush()

    payload = json.loads(_FIXTURE.read_text(encoding="utf-8"))
    monkeypatch.setattr(httpx, "get", lambda *a, **k: _Resp(payload))
    ingested = client.post(f"/internal/sources/{source.id}/run", headers=_INTERNAL).json()

    listing = client.get("/admin/sources", headers=auth_headers(admin))
    assert listing.status_code == 200
    row = next(s for s in listing.json() if s["id"] == str(source.id))
    assert row["adapter_key"] == "opendatasoft"
    assert row["schedule"] == "0 7 * * *"
    assert row["dataset_id"] == "agendas-participatif-des-sorties-en-occitanie"
    assert row["is_active"] is True
    # Counts reflect what the run queued: all pending, none reviewed yet.
    assert row["total_scraped"] == len(ingested) == len(payload["results"])
    assert row["pending_scraped"] == len(ingested)


def test_story_scheduler_runs_only_due_sources(
    client, db, make_city, make_user, grant_role, monkeypatch
):
    """Le planificateur (timer systemd → /internal/sources/run-due) ne lance que les sources dont
    le cron `schedule` est dû : une jamais-lancée part, une lancée à l'instant est sautée."""
    from datetime import UTC, datetime

    seed_categories(db)
    city = make_city()

    def _make(name: str, schedule: str | None, last_run_at: datetime | None) -> Source:
        s = Source(
            name=name,
            type="api",
            adapter_key="opendatasoft",
            city_id=city.id,
            schedule=schedule,
            last_run_at=last_run_at,
            config={
                "base_url": "https://data.laregion.fr",
                "dataset_id": "ds",
                "city_slug": city.slug,
                "field_map": {"title": "titre", "source_url": "url", "start_at": "date_debut"},
            },
        )
        db.add(s)
        db.flush()
        return s

    due = _make("Due — jamais lancée", "0 7 * * 1", None)
    fresh = _make("Pas due — lancée à l'instant", "0 7 * * 1", datetime.now(UTC))
    manual = _make("Manuelle — sans schedule", None, None)

    payload = json.loads(_FIXTURE.read_text(encoding="utf-8"))
    monkeypatch.setattr(httpx, "get", lambda *a, **k: _Resp(payload))

    res = client.post("/internal/sources/run-due", headers=_INTERNAL)
    assert res.status_code == 200
    ran_ids = {r["source_id"] for r in res.json()["ran"]}
    assert str(due.id) in ran_ids
    assert str(fresh.id) not in ran_ids  # ran too recently for a weekly schedule
    assert str(manual.id) not in ran_ids  # no schedule = manual-only


def test_story_run_unknown_source_404(client):
    """Lancer une source inconnue renvoie 404."""
    res = client.post(
        "/internal/sources/00000000-0000-0000-0000-000000000000/run", headers=_INTERNAL
    )
    assert res.status_code == 404 and res.json()["code"] == "source_not_found"
