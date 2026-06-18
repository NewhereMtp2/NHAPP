"""ML provider seams (ADR-052): stub behaviour + real-mode class selection (no network)."""

from __future__ import annotations

import pytest

from app.providers.embeddings import (
    BGE_DIM,
    EMBEDDING_DIM,
    BGEEmbeddingProvider,
    StubEmbeddingProvider,
    get_embedding_provider,
)
from app.providers.llm import MistralProvider, StubLLMProvider, get_llm_provider
from app.providers.reranker import BGEReranker, StubReranker, get_reranker_provider


def test_stub_providers_selected_in_stub_mode():
    assert isinstance(get_embedding_provider(), StubEmbeddingProvider)
    assert isinstance(get_reranker_provider(), StubReranker)
    assert isinstance(get_llm_provider(), StubLLMProvider)


def test_stub_embedding_dim_matches_collection_dim():
    assert StubEmbeddingProvider().dim == EMBEDDING_DIM == 384
    assert BGEEmbeddingProvider.dim == BGE_DIM == 1024


def test_stub_reranker_is_identity():
    order = StubReranker().rerank("query", ["a", "b", "c"])
    assert order == [0, 1, 2]
    assert StubReranker().rerank("q", []) == []


def test_stub_structure_derives_title_and_description():
    # Deterministic offline structuring (ADR-054): first line → title, rest → description.
    out = StubLLMProvider().structure("Soirée Jazz\nUn concert au port.\nEntrée libre.")
    assert out["title"] == "Soirée Jazz"
    assert out["description"] == "Un concert au port. Entrée libre."
    assert StubLLMProvider().structure("   ") == {}


def test_real_mode_selects_real_classes(monkeypatch):
    # Flip ML to real and rebuild settings; classes are selected but never called (no network).
    import app.core.config as config

    monkeypatch.setenv("ML_MODE", "real")
    monkeypatch.setenv("LLM_MODE", "real")  # conftest pins stub; opt the LLM back into real here
    monkeypatch.setenv("MISTRAL_API_KEY", "test-key")  # real LLM requires a key (else stub)
    config.get_settings.cache_clear()
    try:
        assert isinstance(get_embedding_provider(), BGEEmbeddingProvider)
        assert isinstance(get_reranker_provider(), BGEReranker)
        assert isinstance(get_llm_provider(), MistralProvider)
    finally:
        config.get_settings.cache_clear()


def test_real_ml_without_mistral_key_falls_back_to_stub_llm_in_local(monkeypatch):
    # Local dev: ML_MODE=real for TEI embeddings/rerank (no key) but no Mistral key → the LLM
    # degrades to the stub rather than sending an empty `Authorization: Bearer` (would 500).
    import app.core.config as config

    monkeypatch.setenv("ML_MODE", "real")
    monkeypatch.setenv("LLM_MODE", "real")
    monkeypatch.setenv("MISTRAL_API_KEY", "")
    monkeypatch.setenv("ENVIRONMENT", "local")
    config.get_settings.cache_clear()
    try:
        assert isinstance(get_embedding_provider(), BGEEmbeddingProvider)  # real (no key needed)
        assert isinstance(get_llm_provider(), StubLLMProvider)  # degraded
    finally:
        config.get_settings.cache_clear()


def test_real_ml_without_mistral_key_raises_outside_local(monkeypatch):
    # Production/staging: a missing key with ML_MODE=real is a misconfiguration — fail loudly
    # rather than silently writing stub translations into real content.
    import app.core.config as config

    monkeypatch.setenv("ML_MODE", "real")
    monkeypatch.setenv("LLM_MODE", "real")
    monkeypatch.setenv("MISTRAL_API_KEY", "")
    monkeypatch.setenv("ENVIRONMENT", "production")
    config.get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="MISTRAL_API_KEY"):
            get_llm_provider()
    finally:
        config.get_settings.cache_clear()
