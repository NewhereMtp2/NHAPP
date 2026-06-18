from __future__ import annotations

from pydantic import BaseModel


class GeocodeResult(BaseModel):
    """One address suggestion (ADR-065). `label` is the human-readable line used to fill the
    event address; lat/lon are kept for a future precise map pin."""

    label: str
    lat: float
    lon: float
