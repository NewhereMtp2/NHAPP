"""Shared pytest fixtures.

Tests run against a dedicated Postgres database (`newhere_test`) with per-test rollback
isolation via a SAVEPOINT-joined session. The app's `get_db` is overridden to use it.
"""

from __future__ import annotations

import os

# Force the offline notification transport before any app/settings import (settings are
# lru_cached). Guarantees tests never open SMTP even if a dev .env sets dev_email.
os.environ["NOTIFICATION_TRANSPORT"] = "stub"

import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import psycopg
import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import get_db
from app.core.config import get_settings
from app.db.base import Base
from app.main import create_app
from app.models import *  # noqa: F401,F403  (register all tables on Base.metadata)
from app.models.city import City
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
