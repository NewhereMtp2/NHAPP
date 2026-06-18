"""Geocoding/address-autocomplete provider port (ADR-065).

Real mode queries Photon (OpenStreetMap, no API key) and normalizes its GeoJSON to GeocodeResult.
The stub is deterministic and offline (no network in tests/dev): it echoes the query as a
Montpellier address. The browser never calls the third party — this runs server-side (GDPR).
"""

from __future__ import annotations

from typing import Any, Protocol

from app.core.config import get_settings
from app.schemas.geocoding import GeocodeResult

# Montpellier centre — the single active city at launch (ADR-013/057); biases the stub + Photon.
_MTP_LAT, _MTP_LON = 43.6108, 3.8767


class GeocodingProvider(Protocol):
    def search(self, query: str, *, limit: int) -> list[GeocodeResult]: ...


class StubGeocodingProvider:
    """Deterministic, offline suggestions — enough to drive the UI and tests."""

    def search(self, query: str, *, limit: int) -> list[GeocodeResult]:
        q = query.strip()
        if len(q) < 3:
            return []
        candidates = [
            GeocodeResult(label=f"{q}, Montpellier, France", lat=_MTP_LAT, lon=_MTP_LON),
            GeocodeResult(label=f"{q}, 34000 Montpellier, France", lat=_MTP_LAT, lon=_MTP_LON),
        ]
        return candidates[:limit]


class PhotonGeocodingProvider:
    """Photon (OSM) autocomplete (ADR-065). Calls GET {url}/api?q=...&limit=...&lang=fr."""

    def __init__(self) -> None:
        settings = get_settings()
        self._url = settings.geocoding_url.rstrip("/")
        self._ua = settings.geocoding_user_agent

    def search(self, query: str, *, limit: int) -> list[GeocodeResult]:  # pragma: no cover - net
        import httpx

        resp = httpx.get(
            f"{self._url}/api",
            params={"q": query, "limit": limit, "lang": "fr", "lat": _MTP_LAT, "lon": _MTP_LON},
            headers={"User-Agent": self._ua},
            timeout=5.0,
        )
        resp.raise_for_status()
        features = resp.json().get("features", [])
        out: list[GeocodeResult] = []
        for feat in features:
            coords = (feat.get("geometry") or {}).get("coordinates") or [None, None]
            lon, lat = coords[0], coords[1]
            if lat is None or lon is None:
                continue
            label = _format_label(feat.get("properties") or {})
            if label:
                out.append(GeocodeResult(label=label, lat=float(lat), lon=float(lon)))
        return out


def _format_label(props: dict[str, Any]) -> str:
    """Build a readable one-line address from Photon properties."""
    street = " ".join(p for p in (props.get("housenumber"), props.get("street")) if p)
    city = " ".join(p for p in (props.get("postcode"), props.get("city")) if p)
    parts = [props.get("name"), street, city, props.get("country")]
    # De-dup consecutive equal parts (Photon often repeats `name` as the street).
    seen: list[str] = []
    for part in parts:
        if part and (not seen or seen[-1] != part):
            seen.append(part)
    return ", ".join(seen)


def get_geocoding_provider() -> GeocodingProvider:
    if get_settings().geocoding_is_real:
        return PhotonGeocodingProvider()
    return StubGeocodingProvider()
