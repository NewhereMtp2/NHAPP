"""LLM provider stub (ADR-028). The LLM only structures/translates/explains — never the
sole matching engine. Stub does no network call: translation marks the locale.
"""

from __future__ import annotations

import json
import re
from typing import Protocol

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("app.llm")


class LLMProvider(Protocol):
    @property
    def model(self) -> str: ...

    def translate(self, text: str, target_locale: str) -> str: ...

    def structure(self, raw_text: str) -> dict: ...

    def categorize(self, text: str, allowed_slugs: list[str]) -> list[str]: ...


class StubLLMProvider:
    model = "stub-llm"

    def translate(self, text: str, target_locale: str) -> str:
        return f"[{target_locale}] {text}"

    def structure(self, raw_text: str) -> dict:
        # Deterministic, offline: first non-empty line is the title, the rest the description.
        # Enough to exercise the structuring seam in stub/tests (real extraction = Mistral).
        lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
        if not lines:
            return {}
        return {"title": lines[0], "description": " ".join(lines[1:]) or None}

    def categorize(self, text: str, allowed_slugs: list[str]) -> list[str]:
        # Deterministic, offline: keep allowed slugs whose word appears in the text (word-boundary,
        # so "art" doesn't match "Quartet"). Exercises the seam in stub/tests (real = Mistral).
        low = text.lower()
        return [s for s in allowed_slugs if re.search(rf"\b{re.escape(s.lower())}\b", low)]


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

    def structure(self, raw_text: str) -> dict:  # pragma: no cover - real mode (needs API key)
        raw = self._chat(
            'Extract event fields from the text as a strict JSON object with keys "title" and '
            '"description" (string or null). Return only the JSON object, no prose.',
            raw_text,
        )
        try:
            data = json.loads(raw)
        except (json.JSONDecodeError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def categorize(
        self, text: str, allowed_slugs: list[str]
    ) -> list[str]:  # pragma: no cover - real mode (needs API key)
        raw = self._chat(
            "You categorize local events. Choose the 1 to 3 most relevant categories for the event "
            f"from this exact list of slugs: {allowed_slugs}. Return ONLY a JSON array of slugs "
            "taken verbatim from the list (no prose, no new slugs); use [] if none fit.",
            text,
        )
        try:
            data = json.loads(raw)
        except (json.JSONDecodeError, ValueError):
            return []
        if not isinstance(data, list):
            return []
        # Keep only valid slugs, preserve the model's order, dedup, cap at 3.
        allowed = set(allowed_slugs)
        out: list[str] = []
        for slug in data:
            if isinstance(slug, str) and slug in allowed and slug not in out:
                out.append(slug)
        return out[:3]


def get_llm_provider() -> LLMProvider:
    s = get_settings()
    if not s.llm_is_real:
        return StubLLMProvider()
    if s.mistral_api_key:
        return MistralProvider()
    # ML_MODE=real but no Mistral key. In local dev this is common — ML_MODE=real is often set just
    # for the self-hosted TEI embeddings/rerank (which need no key) — so degrade the LLM to the stub
    # instead of sending an empty `Authorization: Bearer` (httpx rejects it, 500-ing event create).
    # Anywhere else, a missing key is a real misconfiguration: fail loudly rather than silently
    # writing stub `[xx] ...` text into production content.
    if s.environment == "local":
        logger.warning("llm_real_without_mistral_key_using_stub")
        return StubLLMProvider()
    raise RuntimeError(
        "ML_MODE=real requires MISTRAL_API_KEY; set the key or use ML_MODE=stub for the LLM."
    )
