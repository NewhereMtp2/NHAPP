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

    # Returns {"categories": [official slugs ⊆ allowed], "tags": [free-form themes]} (ADR-019).
    def classify(self, text: str, allowed_slugs: list[str]) -> dict: ...

    # Offer wizard writing aid (ADR-102): a short French description from a few keywords.
    def describe_offer(self, kind: str, keywords: str) -> str: ...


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

    def classify(self, text: str, allowed_slugs: list[str]) -> dict:
        # Deterministic, offline: official categories = allowed slugs whose word appears in the text
        # (word-boundary, so "art" doesn't match "Quartet"). Free tags need a real LLM → [] in stub.
        low = text.lower()
        cats = [s for s in allowed_slugs if re.search(rf"\b{re.escape(s.lower())}\b", low)]
        return {"categories": cats, "tags": []}

    def describe_offer(self, kind: str, keywords: str) -> str:
        # Deterministic, offline templates — the same ones the client's mock-up used.
        templates = {
            "event": "Rejoignez-nous pour {k} ! Un moment convivial pour rencontrer d'autres "
            "nouveaux arrivants et des habitants. Aucune connaissance préalable requise.",
            "course": "Progressez en {k} dans un petit groupe bienveillant. Chaque séance part de "
            "situations du quotidien : démarches, commerces, voisinage.",
            "service": "Nous vous accompagnons pour {k}. Un interlocuteur unique, des explications "
            "claires et un suivi jusqu'à ce que tout soit réglé.",
            "product": "{K}, vendu au profit de nos actions. Chaque achat soutient directement "
            "l'accueil des nouveaux arrivants.",
            "deal": "Profitez de {k} sur présentation de votre app New Here. Une façon simple de "
            "nous découvrir dès votre arrivée.",
        }
        return templates[kind].format(k=keywords, K=keywords[:1].upper() + keywords[1:])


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

    def describe_offer(self, kind: str, keywords: str) -> str:  # pragma: no cover - real mode
        return self._chat(
            "You write offer descriptions for New Here, an app welcoming newcomers to a French "
            f"city. Write 2-3 warm, concrete sentences in French for an offer of type '{kind}', "
            "from the partner's keywords. No invented facts (no prices, dates, places). Return "
            "only the description.",
            keywords,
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

    def classify(
        self, text: str, allowed_slugs: list[str]
    ) -> dict:  # pragma: no cover - real mode (needs API key)
        raw = self._chat(
            "You classify local events. Return ONLY a JSON object "
            '{"categories": [...], "tags": [...]}. "categories" = 1 to 3 slugs chosen verbatim '
            f'from this exact list: {allowed_slugs} (use [] if none fit). "tags" = up to 5 short '
            'free-form theme keywords in French, lowercase (e.g. "jazz", "randonnée", '
            '"famille"), NOT limited to the list — they capture finer interests. No prose.',
            text,
        )
        try:
            data = json.loads(raw)
        except (json.JSONDecodeError, ValueError):
            return {"categories": [], "tags": []}
        if not isinstance(data, dict):
            return {"categories": [], "tags": []}

        allowed = set(allowed_slugs)
        cats: list[str] = []
        for slug in data.get("categories", []):
            if isinstance(slug, str) and slug in allowed and slug not in cats:
                cats.append(slug)
        tags: list[str] = []
        for tag in data.get("tags", []):
            if isinstance(tag, str) and tag.strip():
                t = tag.strip().lower()
                if t not in tags:
                    tags.append(t)
        return {"categories": cats[:3], "tags": tags[:5]}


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
