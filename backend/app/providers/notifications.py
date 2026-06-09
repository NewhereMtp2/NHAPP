"""Notification provider port + stub (ADR-007/020).

Stub renders the message and returns a fake provider id without any network call. Real
email = Brevo, WhatsApp = Twilio (approved templates only) — TODO(real). Channels are
abstracted so notification state stays independent of delivery.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings


@dataclass
class DeliveryResult:
    provider: str
    provider_message_id: str
    status: str
    rendered: dict


class NotificationProvider(Protocol):
    def send(self, *, channel: str, to: str, title: str, body: str) -> DeliveryResult: ...


class StubNotificationProvider:
    def send(self, *, channel: str, to: str, title: str, body: str) -> DeliveryResult:
        # No network: just render + persist. Channels real in J5+/TODO.
        return DeliveryResult(
            provider="stub",
            provider_message_id=f"stub_{secrets.token_hex(6)}",
            status="sent",
            rendered={"channel": channel, "to": to, "title": title, "body": body},
        )


class BrevoTwilioProvider:
    def send(
        self, *, channel: str, to: str, title: str, body: str
    ) -> DeliveryResult:  # pragma: no cover
        # TODO(real): Brevo (email) / Twilio (WhatsApp approved template) dispatch.
        raise NotImplementedError("Real notification channels not enabled in stub mode")


def get_notification_provider() -> NotificationProvider:
    if get_settings().is_stub:
        return StubNotificationProvider()
    return BrevoTwilioProvider()
