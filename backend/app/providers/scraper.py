"""Source adapters (ADR-036). Per-type adapter maps raw input to the normalized contract.

`fixture_scraper` reads a local JSON file (tests/offline). `opendatasoft` is a real `api` adapter
that queries an Opendatasoft v2.1 dataset and maps records to the normalized contract via a
config-driven field map. Other adapter types (ics/manual) plug in the same way.
"""

from __future__ import annotations

import html
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from app.core.config import get_settings
from app.core.logging import get_logger
from app.schemas.ingestion import NormalizedCandidate

logger = get_logger("app.scraper")


class SourceAdapter(Protocol):
    def fetch(self, config: dict) -> list[NormalizedCandidate]: ...


def _clean_html(text: str) -> str:
    """Strip tags + unescape entities + collapse whitespace (descriptions carry light HTML)."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text))).strip()


def _parse_date(value: Any) -> datetime | None:
    if not value or not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value)  # accepts "2027-05-31" and full ISO datetimes
    except ValueError:
        return None


class FixtureScraperAdapter:
    """Reads candidates from a local fixture file given by config['fixture_path']."""

    adapter_key = "fixture_scraper"

    def fetch(self, config: dict) -> list[NormalizedCandidate]:
        fixture_path = config.get("fixture_path")
        if not fixture_path:
            raise ValueError("fixture_scraper requires config['fixture_path']")
        raw = json.loads(Path(fixture_path).read_text(encoding="utf-8"))
        return [NormalizedCandidate.model_validate(item) for item in raw]


class OpendatasoftAdapter:
    """Real `api` adapter (ADR-036) for Opendatasoft Explore v2.1 datasets (e.g. the Occitanie
    "agenda des sorties"). Field names vary per dataset, so the source→candidate mapping is driven
    by `config['field_map']` (logical key → source field) — the same adapter serves any ODS agenda.

    config: {
      base_url, dataset_id, where?, order_by?, page_size?, max_records?, city_slug?,
      min_date_field?, field_map: {title, description, source_url, start_at, venue_name, address},
    }
    `min_date_field` makes the fetch *incremental* (ADR-036): when set, only records whose date
    field is today-or-later are pulled (`<field> >= date'<today>'`), so past events are never
    re-fetched. Combined with the source_url idempotency in `ingest_candidates`, re-running a source
    (or the n8n cron) is safe and cheap. The fetch is **paginated** (ODS caps `limit` at 100 and
    `offset+limit` at 10000), so we pull *all* matching records — never a silent first-page cap;
    `max_records` is a safety ceiling and any truncation is logged. Categorization (category_slugs)
    is deferred to the LLM step in the pipeline (ADR-054), not here.
    """

    adapter_key = "opendatasoft"

    # ODS Explore v2.1 /records hard limits.
    _MAX_PAGE = 100  # max `limit` per request
    _MAX_WINDOW = 10_000  # max `offset + limit`; beyond this the /exports API is required

    def fetch(self, config: dict) -> list[NormalizedCandidate]:
        import httpx

        base = str(config["base_url"]).rstrip("/")
        dataset = config["dataset_id"]
        url = f"{base}/api/explore/v2.1/catalog/datasets/{dataset}/records"
        where = self._build_where(config)
        order_by = config.get("order_by")
        page_size = min(int(config.get("page_size", self._MAX_PAGE)), self._MAX_PAGE)
        # Safety ceiling; `limit` kept as a backward-compatible alias.
        max_records = config.get("max_records") or config.get("limit")
        # Page cap: source config wins, else the env default (small in dev, unset in staging/prod).
        max_pages = config.get("max_pages", get_settings().ingestion_max_pages)

        records: list[dict] = []
        offset = 0
        pages = 0
        while True:
            limit = min(page_size, self._MAX_WINDOW - offset)
            if max_records is not None:
                limit = min(limit, max_records - len(records))
            if limit <= 0:
                if max_records is None or len(records) < max_records:
                    logger.warning(
                        "opendatasoft_window_truncated",
                        extra={"extra_fields": {"dataset": dataset, "fetched": len(records)}},
                    )
                break

            params: dict[str, Any] = {"limit": limit, "offset": offset}
            if where:
                params["where"] = where
            if order_by:
                params["order_by"] = order_by

            resp = httpx.get(url, params=params, timeout=20.0)
            resp.raise_for_status()
            page = resp.json().get("results", [])
            records.extend(page)
            pages += 1
            if len(page) < limit:  # short page = last page
                break
            if max_pages is not None and pages >= max_pages:  # dev page cap (ADR-036)
                logger.info(
                    "opendatasoft_page_cap",
                    extra={"extra_fields": {"dataset": dataset, "pages": pages}},
                )
                break
            offset += limit

        return [self._to_candidate(rec, config) for rec in records]

    @staticmethod
    def _build_where(config: dict) -> str | None:
        """Combine the static `where` with an optional incremental date floor (`min_date_field`).
        ODSQL date literal syntax: `<field> >= date'YYYY-MM-DD'`."""
        where = config.get("where")
        min_date_field = config.get("min_date_field")
        if min_date_field:
            today = datetime.now(UTC).date().isoformat()
            clause = f"{min_date_field} >= date'{today}'"
            where = f"({where}) and {clause}" if where else clause
        return where

    @staticmethod
    def _to_candidate(rec: dict, config: dict) -> NormalizedCandidate:
        fmap: dict[str, str] = config.get("field_map", {})

        def field(key: str) -> Any:
            return rec.get(fmap.get(key, key))

        title = _clean_html(str(field("title") or ""))  # unescape entities / strip stray markup
        raw_desc = str(field("description") or "")
        return NormalizedCandidate(
            source_url=str(field("source_url") or ""),
            raw_title=title or "(sans titre)",
            raw_content=raw_desc or None,
            title=title or "(sans titre)",
            description=_clean_html(raw_desc) or None,
            city_slug=str(config.get("city_slug") or ""),
            category_slugs=[],  # filled by the LLM categorization step later (it.2)
            start_at=_parse_date(field("start_at")),
            venue_name=(str(field("venue_name")) if field("venue_name") else None),
            address=(str(field("address")) if field("address") else None),
            image_url=(str(field("image_url")) if field("image_url") else None),
        )


_ADAPTERS: dict[str, SourceAdapter] = {
    "fixture_scraper": FixtureScraperAdapter(),
    "opendatasoft": OpendatasoftAdapter(),
}


def get_adapter(adapter_key: str) -> SourceAdapter:
    adapter = _ADAPTERS.get(adapter_key)
    if adapter is None:
        raise ValueError(f"Unknown adapter_key: {adapter_key}")
    return adapter
