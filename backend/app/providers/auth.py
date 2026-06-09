"""Auth provider port + stub implementation.

In stub mode a JWT is signed locally (HS256, `JWT_SECRET`) with the same claim shape as
Supabase (`sub` = auth_user_id), so the rest of the app validates tokens identically.
Real mode = verify against Supabase JWKS; the interface is unchanged. (Runbook ADR-007.)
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


class SupabaseAuthProvider:
    """Real provider — verifies Supabase-issued JWTs via JWKS. Not wired at MVP."""

    def verify_token(self, token: str) -> dict:  # pragma: no cover - real mode
        # TODO(real): fetch Supabase JWKS, verify RS256 signature + audience, cache keys.
        raise NotImplementedError("Supabase JWKS verification not enabled in stub mode")


def get_auth_provider() -> AuthProvider:
    settings = get_settings()
    if settings.is_stub:
        return StubAuthProvider(settings.jwt_secret)
    return SupabaseAuthProvider()
