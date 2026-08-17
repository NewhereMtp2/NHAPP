"""Render outgoing emails from flat MJML templates (ADR-040).

Every email is generated via MJML: a per-(key, locale) `.mjml` file under
`app/templates/email/` is rendered with Jinja2 (variable substitution), then compiled to
responsive HTML by `mrml` (Rust MJML compiler — no Node at runtime, offline). Resilient:
unknown template or compile error falls back to a minimal HTML wrapper so mail still sends.
"""

from __future__ import annotations

import html
from functools import lru_cache
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("app.email")

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates" / "email"
SUPPORTED_LOCALES = ("fr", "en", "es")
DEFAULT_LOCALE = "fr"


@lru_cache
def _env() -> Environment:
    return Environment(
        loader=FileSystemLoader(str(TEMPLATES_DIR)),
        autoescape=select_autoescape(enabled_extensions=("mjml", "html", "xml")),
    )


def _resolve_template(key: str, locale: str) -> str | None:
    """Most specific first: type+locale → type+fr → generic+locale → generic+fr."""
    for name in (
        f"{key}.{locale}.mjml",
        f"{key}.{DEFAULT_LOCALE}.mjml",
        f"_default.{locale}.mjml",
        f"_default.{DEFAULT_LOCALE}.mjml",
    ):
        if (TEMPLATES_DIR / name).exists():
            return name
    return None


def _legal_context(settings, locale: str) -> dict:
    """The legal notice every email carries in its footer (ADR-079). Injected here rather than
    at each call site so no sender can forget it."""
    website = settings.legal_website
    extra = {
        "en": settings.legal_extra_en,
        "es": settings.legal_extra_es,
    }.get(locale) or settings.legal_extra
    return {
        "legal_entity": settings.legal_entity,
        "legal_address": settings.legal_address,
        "legal_siren": settings.legal_siren,
        "legal_rcs": settings.legal_rcs,
        "legal_capital": settings.legal_capital,
        "legal_vat": settings.legal_vat,
        "legal_website": website,
        "legal_website_label": website.replace("https://", "").replace("http://", ""),
        "legal_extra": extra,
    }


def _fallback(context: dict) -> str:
    title = html.escape(str(context.get("title", "")))
    body = html.escape(str(context.get("body", "")))
    return f"<!doctype html><html><body><h1>{title}</h1><p>{body}</p></body></html>"


def render_email(key: str, locale: str, context: dict) -> str:
    """Return the HTML body for a notification email. Never raises."""
    loc = locale if locale in SUPPORTED_LOCALES else DEFAULT_LOCALE
    template_name = _resolve_template(key, loc)
    if template_name is None:
        return _fallback(context)
    try:
        import mrml

        # `app_url` (the deployed SPA base, e.g. https://app.staging.newhere.fr) is injected here so
        # every template's deep-links resolve to the real host, not the localhost default — callers
        # may still override it. `locale` is always the resolved locale so templates can localize
        # static chrome (CTA labels, footer) even when served via the .fr fallback (ADR-040).
        settings = get_settings()
        mjml_source = (
            _env()
            .get_template(template_name)
            .render(
                **{
                    "app_url": settings.app_url,
                    **_legal_context(settings, loc),
                    **context,
                    "locale": loc,
                }
            )
        )
        return mrml.to_html(mjml_source).content
    except Exception as exc:  # missing mrml wheel, bad template, compile error
        logger.warning(
            "email_render_failed",
            extra={"extra_fields": {"key": key, "locale": loc, "error": str(exc)}},
        )
        return _fallback(context)
