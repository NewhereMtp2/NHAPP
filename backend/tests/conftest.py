"""Shared pytest fixtures.

Tests run against a dedicated Postgres database (`newhere_test`) with per-test rollback
isolation via a SAVEPOINT-joined session. The app's `get_db` is overridden to use it.
"""

from __future__ import annotations

import os

# Force offline transports before any app/settings import (settings are lru_cached). Guarantees
# tests never open SMTP / MinIO even if a dev .env sets dev_email or STORAGE_MODE=real.
os.environ["NOTIFICATION_TRANSPORT"] = "stub"
os.environ["STORAGE_MODE"] = "stub"
os.environ["ML_MODE"] = "stub"  # never call TEI/Mistral from tests
os.environ["LLM_MODE"] = "stub"  # idem: a dev .env LLM_MODE=real must not reach the test suite
os.environ["PAYMENT_MODE"] = "stub"  # idem: a dev .env PAYMENT_MODE=real must not call Stripe
os.environ["AUTH_MODE"] = "stub"  # idem: never hit GoTrue from tests
# Single-active-city tenancy (ADR-057): the seam resolves this slug. make_city() defaults to it,
# so provisioning/create flows auto-assign deterministically.
os.environ["ACTIVE_CITY_SLUG"] = "montpellier"

import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import psycopg
import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import get_db
from app.core.config import get_settings
from app.db.base import Base
from app.db.seed import seed_categories
from app.main import create_app
from app.models import *  # noqa: F401,F403  (register all tables on Base.metadata)
from app.models.city import City
from app.models.event import EventOccurrence
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.subscription import Subscription
from app.models.user import User, UserProfile, UserRole
from app.providers.auth import StubAuthProvider
from app.providers.vectors import VectorIndex, get_vector_index

TEST_DB = "newhere_test"


def _test_database_url() -> str:
    base = get_settings().database_url
    # swap the database name for the test database
    return base.rsplit("/", 1)[0] + f"/{TEST_DB}"


def _ensure_test_database() -> None:
    base = get_settings().database_url
    # psycopg connection string to the default db, autocommit to run CREATE DATABASE
    admin = base.replace("postgresql+psycopg://", "postgresql://").rsplit("/", 1)[0] + "/postgres"
    with psycopg.connect(admin, autocommit=True) as conn:
        exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB,)).fetchone()
        if not exists:
            conn.execute(f'CREATE DATABASE "{TEST_DB}"')


@pytest.fixture(scope="session")
def engine():
    _ensure_test_database()
    eng = create_engine(_test_database_url(), future=True)
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture
def db(engine) -> Iterator[Session]:
    connection = engine.connect()
    transaction = connection.begin()
    session = sessionmaker(
        bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
    )()
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def vector_index() -> VectorIndex:
    # In-memory Qdrant: no server needed, isolated per test.
    return VectorIndex(QdrantClient(":memory:"))


@pytest.fixture
def client(db: Session, vector_index: VectorIndex) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_vector_index] = lambda: vector_index
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


# ---- factory helpers -------------------------------------------------------


@pytest.fixture
def make_city(db: Session):
    def _make(slug: str = "montpellier", name: str = "Montpellier") -> City:
        # Get-or-create by slug: the active-city seam (ADR-057) may have already ensured the
        # default city, and explicit re-creation must not violate the unique slug.
        existing = db.execute(select(City).where(City.slug == slug)).scalar_one_or_none()
        if existing is not None:
            return existing
        city = City(slug=slug, name=name, country_code="FR", timezone="Europe/Paris")
        db.add(city)
        db.flush()
        return city

    return _make


@pytest.fixture
def make_user(db: Session):
    def _make(
        email: str,
        *,
        city_id: uuid.UUID | None = None,
        display_name: str = "Test User",
        locale: str = "fr",
        subscribed: bool = True,
    ) -> User:
        user = User(
            auth_user_id=uuid.uuid4(),
            email=email,
            display_name=display_name,
            city_id=city_id,
            locale=locale,
        )
        db.add(user)
        db.flush()
        db.add(UserProfile(user_id=user.id))
        # App access is gated on an active subscription (ADR-016); most test users have one.
        if subscribed:
            db.add(
                Subscription(
                    user_id=user.id,
                    plan="monthly",
                    status="active",
                    current_period_end=datetime.now(UTC) + timedelta(days=30),
                )
            )
        db.flush()
        return user

    return _make


@pytest.fixture
def grant_role(db: Session):
    def _grant(user: User, role: str, city_id: uuid.UUID | None = None) -> UserRole:
        row = UserRole(user_id=user.id, role=role, city_id=city_id)
        db.add(row)
        db.flush()
        return row

    return _grant


@pytest.fixture
def make_partner(db: Session):
    def _make(city_id: uuid.UUID, admin: User) -> Partner:
        org = Organization(name="Acme Events")
        db.add(org)
        db.flush()
        db.add(OrganizationMember(organization_id=org.id, user_id=admin.id, role="partner_admin"))
        partner = Partner(organization_id=org.id, city_id=city_id, name="Acme Events")
        db.add(partner)
        db.flush()
        return partner

    return _make


@pytest.fixture
def auth_headers():
    def _headers(user: User) -> dict[str, str]:
        token = StubAuthProvider(get_settings().jwt_secret).issue_token(
            user.auth_user_id, user.email
        )
        return {"Authorization": f"Bearer {token}"}

    return _headers


# ---- user-story helpers (integration scenarios) ----------------------------


class Actor:
    """A user driving the API in a story. Injects bearer + version header; returns the
    raw httpx Response (use .status_code / .json())."""

    def __init__(self, client: TestClient, headers: dict[str, str]) -> None:
        self._client = client
        self._headers = {**headers, "X-API-Version": "1"}

    def get(self, path: str):
        return self._client.get(path, headers=self._headers)

    def post(self, path: str, json: dict | None = None):
        return self._client.post(path, json=json, headers=self._headers)

    def patch(self, path: str, json: dict | None = None):
        return self._client.patch(path, json=json, headers=self._headers)

    def put(self, path: str, json: dict | None = None):
        return self._client.put(path, json=json, headers=self._headers)

    def delete(self, path: str):
        return self._client.delete(path, headers=self._headers)


@pytest.fixture
def actor(client, auth_headers):
    """Wrap an existing user as a story Actor."""
    return lambda user: Actor(client, auth_headers(user))


@pytest.fixture
def signup(client, make_city):
    """Story entry point: a brand-new identity signs up. Mints a token (the GoTrue seam)
    and calls POST /auth/sync to provision the local account, returning an Actor.

    Ensures the active city exists so provisioning can auto-assign it (ADR-057)."""

    def _signup(email: str) -> Actor:
        make_city()  # ensure the ACTIVE_CITY_SLUG city exists (get-or-create)
        token = StubAuthProvider(get_settings().jwt_secret).issue_token(uuid.uuid4(), email)
        actor = Actor(client, {"Authorization": f"Bearer {token}"})
        resp = actor.post("/auth/sync", {"adult_confirmed": True, "terms_accepted": True})
        assert resp.status_code == 200, resp.text
        return actor

    return _signup


@pytest.fixture
def published_occurrence(client, db, make_city, make_user, grant_role, auth_headers):
    """A published event (created by an admin) with one occurrence, exposing its check-in
    code — ready for register/check-in stories. Returns id, checkin_code, slug, city."""
    seed_categories(db)
    city = make_city()
    admin = make_user("story-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Story Event",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
            "status": "published",
            "capacity": 50,
        },
    )
    assert resp.status_code == 201, resp.text
    detail = resp.json()
    occ_id = detail["occurrences"][0]["id"]
    code = db.execute(
        select(EventOccurrence.checkin_code).where(EventOccurrence.id == uuid.UUID(occ_id))
    ).scalar_one()
    return SimpleNamespace(
        id=occ_id, checkin_code=code, slug=detail["slug"], city=city, event=detail
    )


@pytest.fixture
def paywall(monkeypatch):
    """Restore the ADR-016 paywall (the beta free tier is on by default, ADR-090), for tests that
    exercise the subscription gate itself. Env-based so it survives a settings cache_clear()."""
    monkeypatch.setenv("FREE_TIER_ENABLED", "false")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
