"""Embedding provider port + deterministic stub.

The stub uses feature hashing (no model download, fully offline): texts sharing tokens get
similar vectors, which is enough to demonstrate retrieval. Real BGE-M3 is TODO(real),
behind the same interface. The LLM is never the sole matching engine (ADR-028).
"""

from __future__ import annotations

import hashlib
import math
import re
from typing import Protocol

from app.core.config import get_settings

EMBEDDING_DIM = 384
STUB_MODEL = "stub-hash-v1"

_TOKEN_RE = re.compile(r"[a-z0-9]+")


BGE_DIM = 1024  # BAAI/bge-m3 output dimension


class EmbeddingProvider(Protocol):
    @property
    def model(self) -> str: ...

    @property
    def dim(self) -> int: ...

    def embed(self, text: str) -> list[float]: ...


class StubEmbeddingProvider:
    model = STUB_MODEL
    dim = EMBEDDING_DIM

    def embed(self, text: str) -> list[float]:
        vec = [0.0] * EMBEDDING_DIM
        for token in _TOKEN_RE.findall(text.lower()):
            digest = hashlib.md5(token.encode()).digest()
            idx = int.from_bytes(digest[:4], "big") % EMBEDDING_DIM
            sign = 1.0 if digest[4] & 1 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec))
        if norm == 0:
            vec[0] = 1.0
            return vec
        return [v / norm for v in vec]


class BGEEmbeddingProvider:
    """BAAI/bge-m3 served by a HuggingFace TEI container (ADR-052). Calls TEI's `/embed`."""

    model = "bge-m3"
    dim = BGE_DIM

    def __init__(self) -> None:
        self._url = get_settings().embeddings_url.rstrip("/")

    def embed(self, text: str) -> list[float]:  # pragma: no cover - real mode (needs TEI)
        import httpx

        resp = httpx.post(f"{self._url}/embed", json={"inputs": text}, timeout=30.0)
        resp.raise_for_status()
        return resp.json()[0]  # TEI returns one vector per input


def get_embedding_provider() -> EmbeddingProvider:
    if get_settings().ml_is_real:
        return BGEEmbeddingProvider()
    return StubEmbeddingProvider()
