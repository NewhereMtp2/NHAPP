"""Top-level API router aggregating all feature routers."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import auth, categories, health, partners, profile

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(categories.router)
api_router.include_router(profile.router)
api_router.include_router(partners.router)
