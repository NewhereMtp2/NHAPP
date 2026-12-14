from __future__ import annotations

from app.providers.notifications import DevEmailProvider, build_email
from app.services.email_render import render_email


def test_render_event_recommendation_mjml():
    html = render_email(
        "event_recommendation",
        "en",
        {"title": "Events picked for you", "body": "Have a look", "event_title": "Jazz Night"},
    )
    assert "<html" in html.lower()  # MJML compiled to real HTML
    assert "Jazz Night" in html
    assert "See events" in html  # CTA from the en template


def test_email_deeplinks_use_the_configured_app_url_not_localhost(monkeypatch):
    """Deep-link buttons resolve to the deployed SPA host (settings.app_url), not the localhost
    template default — regression for staging emails pointing at localhost."""
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "app_url", "https://app.staging.newhere.fr")
    html = render_email(
        "event_recommendation", "fr", {"title": "T", "body": "B", "event_title": "E"}
    )
    assert "https://app.staging.newhere.fr/app" in html
    assert "localhost" not in html


def test_all_emails_share_the_header_and_localized_footer():
    """Every email uses the common header + a footer localized via the shared layout (emails.md)."""
    en = render_email("event_recommendation", "en", {"title": "T", "body": "B"})
    assert "NewHere" in en  # shared header wordmark
    assert "you're a NewHere member" in en  # localized shared footer (en)
    es = render_email("_default", "es", {"title": "T", "body": "B"})
    assert "miembro de NewHere" in es  # localized shared footer (es)


def test_match_email_localizes_cta_via_fr_fallback():
    """match has only a .fr template, but its CTA localizes through the injected `locale` var,
    so an English recipient gets an English button (no more French leak — locale gap filled)."""
    en = render_email("match", "en", {"title": "New match", "body": "B", "match_url": "http://x"})
    assert "See my matches" in en
    fr = render_email("match", "fr", {"title": "Match", "body": "B", "match_url": "http://x"})
    assert "Voir mes rencontres" in fr


def test_render_falls_back_to_default_template():
    html = render_email("unknown_type", "fr", {"title": "Bonjour", "body": "Corps"})
    assert "<html" in html.lower()
    assert "Bonjour" in html
    assert "NewHere" in html  # generic _default template


def test_render_unsupported_locale_falls_back_to_fr():
    html = render_email(
        "event_recommendation", "de", {"title": "T", "body": "B", "event_title": "E"}
    )
    assert "Voir les événements" in html  # fr CTA


def test_build_email_multipart_and_channel_prefix():
    msg = build_email(
        channel="whatsapp",
        to="u@example.com",
        subject="Hello",
        text="plain",
        html="<html><body>hi</body></html>",
        sender="NewHere <no-reply@newhere.local>",
    )
    assert msg["Subject"] == "[whatsapp] Hello"  # simulated channel tagged
    assert msg["To"] == "u@example.com"
    assert msg.is_multipart()
    types = {part.get_content_type() for part in msg.walk()}
    assert "text/plain" in types
    assert "text/html" in types


def test_dev_email_provider_failed_when_smtp_unreachable(monkeypatch):
    # Point at a closed port so the send fails fast and is reported, not raised.
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "127.0.0.1")
    monkeypatch.setattr(settings, "smtp_port", 65533)
    result = DevEmailProvider().send(
        channel="email", to="u@example.com", title="t", body="b", html="<p>b</p>"
    )
    assert result.status == "failed"
    assert result.provider == "dev_email"


def _brevo(monkeypatch, response):
    """Capture the Brevo call instead of hitting the network (ADR-099)."""
    import httpx

    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "brevo_api_key", "xkeysib-test")
    monkeypatch.setattr(settings, "smtp_from", "New Here <bonjour@newhere.fr>")
    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append({"url": url, "json": json, "headers": headers})
        return httpx.Response(response[0], json=response[1], request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", fake_post)
    return calls


def test_brevo_provider_sends_html_email(monkeypatch):
    from app.providers.notifications import BrevoTwilioProvider

    calls = _brevo(monkeypatch, (201, {"messageId": "<abc@brevo>"}))
    result = BrevoTwilioProvider().send(
        channel="email", to="u@example.com", title="Votre billet", body="b", html="<p>b</p>"
    )
    assert result.status == "sent" and result.provider_message_id == "<abc@brevo>"
    sent = calls[0]["json"]
    assert sent["sender"] == {"name": "New Here", "email": "bonjour@newhere.fr"}
    assert sent["to"] == [{"email": "u@example.com"}] and sent["htmlContent"] == "<p>b</p>"
    assert calls[0]["headers"]["api-key"] == "xkeysib-test"


def test_brevo_provider_reports_a_refusal_without_raising(monkeypatch):
    from app.providers.notifications import BrevoTwilioProvider

    _brevo(monkeypatch, (401, {"message": "Key not found"}))
    result = BrevoTwilioProvider().send(channel="email", to="u@example.com", title="t", body="b")
    assert result.status == "failed" and "Key not found" in result.rendered["error"]


def test_brevo_provider_skips_channels_not_built(monkeypatch):
    from app.providers.notifications import BrevoTwilioProvider

    calls = _brevo(monkeypatch, (201, {}))
    result = BrevoTwilioProvider().send(channel="whatsapp", to="+33600000000", title="t", body="b")
    assert result.status == "skipped" and calls == []
