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
    """Mistral Small via the chat-completions API (ADR-028/052). Typical example impl — set
    MISTRAL_API_KEY and INTEGRATIONS_MODE=real to enable. Self-hosting (vLLM/Ollama) is the same
    code with a different MISTRAL_BASE_URL."""

    def __init__(self) -> None:
        s = get_settings()
        self._key = s.mistral_api_key
        self._base = s.mistral_base_url.rstrip("/")
        self.model = s.mistral_model

    def _chat(self, system: str, user: str) -> str:  # pragma: no cover - real mode (needs API key)
        import httpx

        resp = httpx.post(
            f"{self._base}/chat/completions",
            headers={"Authorization": f"Bearer {self._key}"},
            json={
                "model": self.model,
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"].strip()

    def translate(self, text: str, target_locale: str) -> str:  # pragma: no cover - real mode
        return self._chat(
            f"Translate the text into locale '{target_locale}'. Return only the translation.",
            text,
        )


def get_llm_provider() -> LLMProvider:
    if get_settings().ml_is_real:
        return MistralProvider()
    return StubLLMProvider()
