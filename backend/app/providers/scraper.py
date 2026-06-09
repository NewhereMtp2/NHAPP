"""Source adapters (ADR-036). Per-type adapter maps raw input to the normalized contract.

The `scraper` adapter here is fixture-based: it reads a local JSON file (never a real site)
and returns normalized candidates. In real mode the LLM (Mistral) structures scraped HTML;
that is TODO(real). Other adapter types (ics/api/manual) plug in the same way.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol

from app.schemas.ingestion import NormalizedCandidate


class SourceAdapter(Protocol):
    def fetch(self, config: dict) -> list[NormalizedCandidate]: ...


class FixtureScraperAdapter:
    """Reads candidates from a local fixture file given by config['fixture_path']."""

    adapter_key = "fixture_scraper"

    def fetch(self, config: dict) -> list[NormalizedCandidate]:
        fixture_path = config.get("fixture_path")
        if not fixture_path:
            raise ValueError("fixture_scraper requires config['fixture_path']")
        raw = json.loads(Path(fixture_path).read_text(encoding="utf-8"))
        return [NormalizedCandidate.model_validate(item) for item in raw]


_ADAPTERS: dict[str, SourceAdapter] = {
    "fixture_scraper": FixtureScraperAdapter(),
}


def get_adapter(adapter_key: str) -> SourceAdapter:
    adapter = _ADAPTERS.get(adapter_key)
    if adapter is None:
        raise ValueError(f"Unknown adapter_key: {adapter_key}")
    return adapter
