"""LLM provider stub (ADR-028). The LLM only structures/translates/explains — never the
sole matching engine. Stub does no network call: translation marks the locale.
"""

from __future__ import annotations

from typing import Protocol

from app.core.config import get_settings


class LLMProvider(Protocol):
    @property
    def model(self) -> str: ...

    def translate(self, text: str, target_locale: str) -> str: ...


class StubLLMProvider:
    model = "stub-llm"

    def translate(self, text: str, target_locale: str) -> str:
        return f"[{target_locale}] {text}"


class MistralProvider:
    model = "mistral-small"

    def translate(self, text: str, target_locale: str) -> str:  # pragma: no cover - real mode
        # TODO(real): call Mistral Small for translation.
        raise NotImplementedError("Mistral not enabled in stub mode")


def get_llm_provider() -> LLMProvider:
    if get_settings().is_stub:
        return StubLLMProvider()
    return MistralProvider()
