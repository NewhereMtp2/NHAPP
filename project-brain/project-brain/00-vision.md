# 00 - Vision

## Product name

NewHere

## One-line vision

NewHere helps people discover relevant local events, meet people with shared interests, and access local partner offers through a web app and notification channels such as WhatsApp, email and push notifications.

## Problem

People arriving in or living in a city often struggle to find relevant events, identify which ones match their interests, and meet people around them. Local partners also need better ways to reach qualified users with events, offers and services.

## Product pillars

1. Event discovery and recommendation
2. User-to-event matching
3. Social connection around events
4. Local partner offers and promotions
5. Multi-channel notifications

## MVP goal

Validate that users want personalized local event recommendations and that notifications drive meaningful engagement.

## MVP scope

- Multilingual UI and content in French, English and Spanish (LLM-translated content)
- User authentication
- User profile and interests
- Event catalog
- Scraped event ingestion with admin review
- Manual event creation by admins
- Event recommendations
- WhatsApp/email/push notification abstraction
- Stripe user subscriptions (required to access the app)
- Event registration (free events) and ticket payment (paid events)
- Subscriber discount on paid events
- Public embeddable event checkout (iframe) for anonymous visitors
- Basic partner and offer management
- Basic moderation tools

## Non-goals for MVP

- Full social network
- Automatic publishing of scraped events
- Advanced payout system for partners
- Native mobile app
- SSR/SEO optimization
- Complex ticketing marketplace

## Success metrics

- Users complete onboarding
- Users receive relevant event recommendations
- Users click notifications
- Users register for events
- Users return after the first recommendation
- Partners create or provide useful offers

## Strategic principles

- Each city is a tenant; city-scoped data is isolated by `city_id`, in a single deployment (ADR-013).
- FastAPI is the business core.
- n8n is automation only.
- PostgreSQL/Supabase is the source of truth.
- Qdrant is a derived vector index, never the source of truth.
- Frontend talks to FastAPI, not directly to database tables.
- Notifications are channel-agnostic.
- Local first, staging next, production last.
