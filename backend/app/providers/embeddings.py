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


class EmbeddingProvider(Protocol):
    @property
    def model(self) -> str: ...

    def embed(self, text: str) -> list[float]: ...


class StubEmbeddingProvider:
    model = STUB_MODEL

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
    model = "bge-m3"

    def embed(self, text: str) -> list[float]:  # pragma: no cover - real mode
        # TODO(real): load BGE-M3 and return its embedding (dim 1024).
        raise NotImplementedError("BGE-M3 not enabled in stub mode")


def get_embedding_provider() -> EmbeddingProvider:
    if get_settings().is_stub:
        return StubEmbeddingProvider()
    return BGEEmbeddingProvider()
