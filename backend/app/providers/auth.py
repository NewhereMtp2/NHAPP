"""Auth provider port + implementations.

Identity is self-hosted GoTrue (supabase/auth) on our own Postgres (ADR-039) — no Supabase
subscription. GoTrue signs JWTs HS256 with a shared secret; FastAPI verifies them here. In
stub mode a JWT is signed locally (same `sub` = auth_user_id claim shape) so the rest of the
app validates tokens identically and tests stay offline.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Protocol

import jwt

from app.core.config import get_settings

ALGORITHM = "HS256"
DEFAULT_TTL = timedelta(hours=12)


class TokenError(Exception):
    """Raised when a token cannot be validated."""


class AuthProvider(Protocol):
    def verify_token(self, token: str) -> dict:
        """Return the validated claims, or raise TokenError."""
        ...


class StubAuthProvider:
    """Local HS256 provider. Issues and verifies dev tokens (stub mode only)."""

    def __init__(self, secret: str) -> None:
        self._secret = secret

    def issue_token(self, auth_user_id: uuid.UUID, email: str, ttl: timedelta = DEFAULT_TTL) -> str:
        now = datetime.now(UTC)
        claims = {
            "sub": str(auth_user_id),
            "email": email,
            "iat": int(now.timestamp()),
            "exp": int((now + ttl).timestamp()),
        }
        return jwt.encode(claims, self._secret, algorithm=ALGORITHM)

    def verify_token(self, token: str) -> dict:
        try:
            return jwt.decode(token, self._secret, algorithms=[ALGORITHM])
        except jwt.PyJWTError as exc:  # invalid signature / expired / malformed
            raise TokenError(str(exc)) from exc


class GoTrueAuthProvider:
    """Verifies JWTs issued by self-hosted GoTrue (HS256, shared secret + audience)."""

    def __init__(self, secret: str, audience: str) -> None:
        self._secret = secret
        self._audience = audience

    def verify_token(self, token: str) -> dict:
        try:
            return jwt.decode(
                token,
                self._secret,
                algorithms=[ALGORITHM],
                audience=self._audience,
            )
        except jwt.PyJWTError as exc:  # invalid signature / expired / wrong aud / malformed
            raise TokenError(str(exc)) from exc


class DevAuthProvider:
    """Local dev: accept BOTH a real GoTrue token (aud=authenticated) and a /dev/login stub
    token (no aud). Lets the browser GoTrue flow and quick API testing work side by side
    without flipping AUTH_MODE. Not for production."""

    def __init__(self, stub_secret: str, gotrue_secret: str, gotrue_aud: str) -> None:
        self._gotrue = GoTrueAuthProvider(gotrue_secret, gotrue_aud)
        self._stub = StubAuthProvider(stub_secret)

    def verify_token(self, token: str) -> dict:
        try:
            return self._gotrue.verify_token(token)  # GoTrue tokens carry aud
        except TokenError:
            return self._stub.verify_token(token)  # fall back to stub (no aud)


def get_auth_provider() -> AuthProvider:
    settings = get_settings()
    if settings.auth_is_real:
        return GoTrueAuthProvider(settings.gotrue_jwt_secret, settings.gotrue_jwt_aud)
    return DevAuthProvider(settings.jwt_secret, settings.gotrue_jwt_secret, settings.gotrue_jwt_aud)
