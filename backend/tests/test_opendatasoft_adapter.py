"""OpendatasoftAdapter (ADR-036) — config-driven mapping of an ODS dataset to NormalizedCandidate.

Hermetic test: the captured fixture is replayed via a monkeypatched httpx.get (no network).
The `live` test hits data.laregion.fr and is skipped unless RUN_LIVE=1.
"""

from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path

import httpx
import pytest

from app.providers.scraper import OpendatasoftAdapter

_FIXTURE = Path(__file__).parent / "fixtures" / "sources" / "occitanie_sample.json"

# Occitanie "agenda des sorties" — the config a `sources` row will carry later (it.3).
OCCITANIE_CONFIG = {
    "base_url": "https://data.laregion.fr",
    "dataset_id": "agendas-participatif-des-sorties-en-occitanie",
    "order_by": "date_debut desc",
    "limit": 5,
    "city_slug": "montpellier",
    "field_map": {
        "title": "titre",
        "description": "description",
        "source_url": "url",
        "start_at": "date_debut",
        "venue_name": "commune",
        "address": "adresse",
    },
}


def test_opendatasoft_adapter_maps_records(monkeypatch):
    payload = json.loads(_FIXTURE.read_text(encoding="utf-8"))

    class _Resp:
        def raise_for_status(self) -> None: ...
        def json(self) -> dict:
            return payload

    def fake_get(url, params=None, timeout=None):
        assert "agendas-participatif" in url
        assert params["limit"] == 5 and params["order_by"] == "date_debut desc"
        return _Resp()

    monkeypatch.setattr(httpx, "get", fake_get)

    candidates = OpendatasoftAdapter().fetch(OCCITANIE_CONFIG)

    assert len(candidates) == len(payload["results"]) >= 1
    for c in candidates:
        assert c.title and c.title != "(sans titre)"
        assert c.source_url.startswith("http")
        assert c.city_slug == "montpellier"
        assert c.category_slugs == []  # categorization is a later (LLM) step
        # description is cleaned: no raw tags/entities leak through
        if c.description:
            assert "<" not in c.description and "&nbsp;" not in c.description
    # At least one record carries a parsed date + an address from the mapping.
    assert any(isinstance(c.start_at, datetime) for c in candidates)
    assert any(c.address for c in candidates)


@pytest.mark.live
def test_opendatasoft_adapter_live_latest_5():
    if not os.environ.get("RUN_LIVE"):
        pytest.skip("set RUN_LIVE=1 to hit data.laregion.fr")

    candidates = OpendatasoftAdapter().fetch(OCCITANIE_CONFIG)
    assert 1 <= len(candidates) <= 5
    for c in candidates:
        assert c.title and c.source_url.startswith("http")
        print(f"\n• {c.title}\n  {c.start_at} — {c.address}\n  {c.source_url}")
