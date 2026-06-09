"""Product analytics abstraction (ADR-038).

Vendor-neutral `track(event, props)`; Mixpanel later. Kept separate from operational
logs and Sentry. Stub implementation just logs to a dedicated channel.
"""

from __future__ import annotations

from app.core.logging import get_logger

_analytics_logger = get_logger("app.analytics")


def track(event: str, props: dict[str, object] | None = None) -> None:
    """Record a product-analytics event. Swap the body for a real vendor later."""
    _analytics_logger.info(
        "track",
        extra={"extra_fields": {"event": event, "props": props or {}}},
    )
