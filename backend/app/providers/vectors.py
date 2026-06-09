"""Vector index wrapper over Qdrant (ADR-006: derived, rebuildable index).

Uses the local Qdrant from docker-compose in dev. Tests inject an in-memory client
(QdrantClient(":memory:")) via the get_vector_index dependency override.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from functools import lru_cache

from qdrant_client import QdrantClient
from qdrant_client.http import models as qm

from app.core.config import get_settings

EVENTS_COLLECTION = "events"


@dataclass
class SearchHit:
    point_id: str
    score: float
    payload: dict


class VectorIndex:
    def __init__(self, client: QdrantClient) -> None:
        self.client = client

    def ensure_collection(self, name: str, dim: int) -> None:
        if not self.client.collection_exists(name):
            self.client.create_collection(
                collection_name=name,
                vectors_config=qm.VectorParams(size=dim, distance=qm.Distance.COSINE),
            )

    def upsert(self, name: str, point_id: str, vector: list[float], payload: dict) -> None:
        self.client.upsert(
            collection_name=name,
            points=[qm.PointStruct(id=point_id, vector=vector, payload=payload)],
        )

    def search(
        self, name: str, vector: list[float], *, city_id: uuid.UUID | None, limit: int
    ) -> list[SearchHit]:
        if not self.client.collection_exists(name):
            return []
        query_filter = None
        if city_id is not None:
            query_filter = qm.Filter(
                must=[qm.FieldCondition(key="city_id", match=qm.MatchValue(value=str(city_id)))]
            )
        results = self.client.query_points(
            collection_name=name,
            query=vector,
            query_filter=query_filter,
            limit=limit,
        ).points
        return [
            SearchHit(point_id=str(p.id), score=p.score, payload=p.payload or {}) for p in results
        ]


@lru_cache
def get_vector_index() -> VectorIndex:
    return VectorIndex(QdrantClient(url=get_settings().qdrant_url))
