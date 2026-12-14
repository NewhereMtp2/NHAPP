"""Notification provider port + transports (ADR-007/020/040).

Channels are abstracted so notification state stays independent of delivery. Every email is
generated via MJML (see app/services/email_render). Transports:
- stub: render + return a fake id, no network (tests).
- dev_email: send EVERY channel as an email via local SMTP (Mailpit) — WhatsApp/push are
  simulated as email while we have no real credentials.
- real: Brevo transactional API for email (ADR-099); WhatsApp/push skipped until Twilio.
"""

from __future__ import annotations

import secrets
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Protocol

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("app.notifications")


@dataclass
class DeliveryResult:
    provider: str
    provider_message_id: str
    status: str
    rendered: dict


def build_email(
    *, channel: str, to: str, subject: str, text: str, html: str | None, sender: str
) -> EmailMessage:
    """Build a multipart (text + HTML) email. Non-email channels are tagged in the subject
    so simulated WhatsApp/push pushes are recognizable in the dev inbox."""
    msg = EmailMessage()
    prefix = "" if channel == "email" else f"[{channel}] "
    msg["Subject"] = f"{prefix}{subject}"
    msg["From"] = sender
    msg["To"] = to
    msg.set_content(text or subject)
    if html:
        msg.add_alternative(html, subtype="html")
    return msg


class NotificationProvider(Protocol):
    def send(
        self, *, channel: str, to: str, title: str, body: str, html: str | None = None
    ) -> DeliveryResult: ...


class StubNotificationProvider:
    def send(
        self, *, channel: str, to: str, title: str, body: str, html: str | None = None
    ) -> DeliveryResult:
        # No network: just render + persist. Records whether an HTML body was produced.
        return DeliveryResult(
            provider="stub",
            provider_message_id=f"stub_{secrets.token_hex(6)}",
            status="sent",
            rendered={"channel": channel, "to": to, "title": title, "has_html": bool(html)},
        )


class DevEmailProvider:
    """Send every channel as an email via local SMTP (Mailpit). Dev only."""

    def send(
        self, *, channel: str, to: str, title: str, body: str, html: str | None = None
    ) -> DeliveryResult:
        settings = get_settings()
        msg = build_email(
            channel=channel,
            to=to,
            subject=title,
            text=body,
            html=html,
            sender=settings.smtp_from,
        )
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                if settings.smtp_starttls:
                    smtp.starttls()
                if settings.smtp_user:
                    smtp.login(settings.smtp_user, settings.smtp_password)
                smtp.send_message(msg)
            return DeliveryResult(
                provider="dev_email",
                provider_message_id=msg["Message-ID"] or f"dev_{secrets.token_hex(6)}",
                status="sent",
                rendered={"channel": channel, "to": to, "subject": msg["Subject"]},
            )
        except OSError as exc:  # SMTP unreachable / send failure — don't break the flow
            logger.warning(
                "dev_email_send_failed", extra={"extra_fields": {"to": to, "error": str(exc)}}
            )
            return DeliveryResult(
                provider="dev_email",
                provider_message_id="",
                status="failed",
                rendered={"channel": channel, "to": to, "error": str(exc)},
            )


BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email"


def _parse_sender(sender: str) -> dict:
    """'New Here <bonjour@newhere.fr>' → {"name": "New Here", "email": "bonjour@newhere.fr"}."""
    from email.utils import parseaddr

    name, email = parseaddr(sender)
    return {"name": name or "New Here", "email": email}


class BrevoTwilioProvider:
    """Real transport (ADR-099): email through Brevo's transactional API. WhatsApp/push are not
    built yet (Twilio approved templates): they are reported `skipped`, never faked as email."""

    def send(
        self, *, channel: str, to: str, title: str, body: str, html: str | None = None
    ) -> DeliveryResult:
        import httpx

        if channel != "email":
            return DeliveryResult(
                provider="brevo",
                provider_message_id="",
                status="skipped",
                rendered={"channel": channel, "to": to, "reason": "channel not built"},
            )
        settings = get_settings()
        payload = {
            "sender": _parse_sender(settings.smtp_from),
            "to": [{"email": to}],
            "subject": title,
            "textContent": body or title,
        }
        if html:
            payload["htmlContent"] = html
        try:
            resp = httpx.post(
                BREVO_SEND_URL,
                json=payload,
                headers={"api-key": settings.brevo_api_key, "accept": "application/json"},
                timeout=10,
            )
            resp.raise_for_status()
            return DeliveryResult(
                provider="brevo",
                provider_message_id=str(resp.json().get("messageId", "")),
                status="sent",
                rendered={"channel": channel, "to": to, "subject": title},
            )
        except httpx.HTTPError as exc:  # never break the business flow on a delivery failure
            detail = getattr(getattr(exc, "response", None), "text", "") or str(exc)
            logger.warning(
                "brevo_send_failed", extra={"extra_fields": {"to": to, "error": detail[:300]}}
            )
            return DeliveryResult(
                provider="brevo",
                provider_message_id="",
                status="failed",
                rendered={"channel": channel, "to": to, "error": detail[:300]},
            )


def get_notification_provider() -> NotificationProvider:
    transport = get_settings().notification_transport
    if transport == "dev_email":
        return DevEmailProvider()
    if transport == "real":
        return BrevoTwilioProvider()
    return StubNotificationProvider()
