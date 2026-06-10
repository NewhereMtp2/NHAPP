"""Error catalog integrity (ADR-045)."""

from __future__ import annotations

from app.core.errors import ERROR_CATALOG, problem
from app.core.problem import ProblemException


def test_catalog_entries_are_well_formed():
    for code, entry in ERROR_CATALOG.items():
        status, title, detail = entry
        assert 400 <= status <= 599, code
        assert title and detail, code


def test_problem_builds_from_catalog():
    p = problem("occurrence_not_found")
    assert isinstance(p, ProblemException)
    assert (p.status_code, p.code) == (404, "occurrence_not_found")
    assert p.detail == ERROR_CATALOG["occurrence_not_found"][2]


def test_problem_detail_override():
    assert problem("forbidden", "Custom reason").detail == "Custom reason"
