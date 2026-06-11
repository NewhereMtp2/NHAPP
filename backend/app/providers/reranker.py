"""Reranker provider port + stub (ADR-028/052).

After Qdrant retrieval, a cross-encoder (BAAI/bge-reranker-base, served by TEI) reorders the
candidates against the query. The LLM is never the ranking engine. `rerank` returns the document
indices best-first; the stub is the identity (keeps retrieval order) so behaviour is unchanged in
stub mode.
"""

from __future__ import annotations

from typing import Protocol

from app.core.config import get_settings


class RerankerProvider(Protocol):
    @property
    def model(self) -> str: ...

    def rerank(self, query: str, documents: list[str]) -> list[int]:
        """Return the indices of `documents` ordered best-first for `query`."""
        ...


class StubReranker:
    model = "stub-rerank"

    def rerank(self, query: str, documents: list[str]) -> list[int]:
        return list(range(len(documents)))  # identity: preserve retrieval order


class BGEReranker:
    """BAAI/bge-reranker-base served by a TEI container (ADR-052). Calls TEI's `/rerank`."""

    model = "bge-reranker-base"

    def __init__(self) -> None:
        self._url = get_settings().reranker_url.rstrip("/")

    def rerank(self, query: str, documents: list[str]) -> list[int]:  # pragma: no cover - real mode
        if not documents:
            return []
        import httpx

        resp = httpx.post(
            f"{self._url}/rerank",
            json={"query": query, "texts": documents},
            timeout=30.0,
        )
        resp.raise_for_status()
        # TEI returns [{"index": i, "score": s}, ...] already sorted best-first.
        return [item["index"] for item in resp.json()]


def get_reranker_provider() -> RerankerProvider:
    if get_settings().ml_is_real:
        return BGEReranker()
    return StubReranker()
