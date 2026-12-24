"""The offer wizard (ADR-102): one short path for every kind of partner offer.

The wizard's work in progress lives in `offer_drafts.state` (its own JSON, saved on every change)
so a draft resumes on any device. Submitting materializes it through the existing services:

- `event` / `course` → an Event (a course is an event whose N weekly sessions are occurrences);
- `service` / `product` / `deal` → an Offer.

Partner content is still reviewed (ADR-072): a partner's submission lands in `pending_review`;
an admin's is published straight away. The same wizard serves New Here admins, who publish for
New Here (no partner) or on behalf of a partner.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import assert_same_city
from app.core.config import get_settings
from app.core.errors import problem
from app.core.logging import get_logger
from app.core.tenancy import resolve_current_city
from app.models.city import City
from app.models.event import Event, EventTariff
from app.models.offer import Offer, OfferDraft
from app.models.organization import Partner
from app.services.partner import managed_partner_ids

logger = get_logger("app.offer_wizard")

KINDS = ("event", "course", "service", "product", "deal")
EVENT_KINDS = ("event", "course")
PAYMENT_MODES = ("free", "app", "onsite")
VAT_RATES = ("none", "20", "10", "5.5", "exonere")
VAT_REGIMES = ("assujetti", "franchise", "exonere")
LEGAL_FORMS = (
    "association",
    "micro_entreprise",
    "societe",
    "collectivite",
    "particulier_connector",
)
RECURRENCE = {"once": "none", "week": "weekly", "month": "monthly"}
MAX_TITLE = 60
_ADMIN = ("admin", "super_admin")


# ---- access ----------------------------------------------------------------------------------


def _is_admin(user: CurrentUser) -> bool:
    return user.has_role(*_ADMIN)


def _check_owner(db: Session, user: CurrentUser, partner_id: uuid.UUID | None) -> uuid.UUID:
    """Who the draft is for, and its city. Partner → membership (or an admin of its city);
    no partner → New Here, admin only."""
    if partner_id is None:
        if not _is_admin(user):
            raise problem("partner_required")
        return resolve_current_city(db).id
    partner = db.get(Partner, partner_id)
    if partner is None or partner.status == "archived":
        raise problem("partner_not_found")
    if partner_id in managed_partner_ids(db, user.id):
        if partner.status in ("suspended", "archived"):
            raise problem("partner_suspended")
        return partner.city_id
    if _is_admin(user):
        assert_same_city(user, partner.city_id)
        return partner.city_id
    raise problem("forbidden", "Not a member of this partner.")


def get_draft(db: Session, user: CurrentUser, draft_id: uuid.UUID) -> OfferDraft:
    draft = db.get(OfferDraft, draft_id)
    if draft is None:
        raise problem("draft_not_found")
    try:
        _check_owner(db, user, draft.partner_id)
    except Exception:  # noqa: BLE001 - another partner's draft is simply not found
        raise problem("draft_not_found") from None
    return draft


def list_drafts(db: Session, user: CurrentUser, partner_id: uuid.UUID | None) -> list[OfferDraft]:
    _check_owner(db, user, partner_id)
    q = select(OfferDraft).where(OfferDraft.status == "draft")
    q = q.where(
        OfferDraft.partner_id.is_(None)
        if partner_id is None
        else OfferDraft.partner_id == partner_id
    )
    return list(db.execute(q.order_by(OfferDraft.updated_at.desc())).scalars())


def create_draft(
    db: Session, user: CurrentUser, partner_id: uuid.UUID | None, state: dict
) -> OfferDraft:
    city_id = _check_owner(db, user, partner_id)
    draft = OfferDraft(city_id=city_id, partner_id=partner_id, author_id=user.id, state=state or {})
    db.add(draft)
    db.flush()
    return draft


def save_draft(db: Session, user: CurrentUser, draft_id: uuid.UUID, state: dict) -> OfferDraft:
    draft = get_draft(db, user, draft_id)
    if draft.status != "draft":
        raise problem("draft_already_submitted")
    draft.state = state or {}
    draft.updated_at = datetime.now(UTC)
    db.flush()
    return draft


def delete_draft(db: Session, user: CurrentUser, draft_id: uuid.UUID) -> None:
    db.delete(get_draft(db, user, draft_id))
    db.flush()


def duplicate_draft(db: Session, user: CurrentUser, draft_id: uuid.UUID) -> OfferDraft:
    """« Dupliquer cette offre »: same content as a new draft, « (copie) » on the title, dates
    emptied, attestation to give again (spec §6)."""
    source = get_draft(db, user, draft_id)
    state = dict(source.state or {})
    if state.get("title"):
        state["title"] = f"{state['title']} (copie)"[:MAX_TITLE]
    for key in ("date", "time", "valid_until"):
        state[key] = ""
    state["tariffs"] = [{**t, "starts": "", "ends": ""} for t in state.get("tariffs") or []]
    state["attested"] = False
    state["step"] = 1
    return create_draft(db, user, source.partner_id, state)


# ---- settings shown by the wizard ------------------------------------------------------------


def wizard_settings(db: Session, user: CurrentUser, partner_id: uuid.UUID | None) -> dict:
    """What the wizard prefills from the profile (spec principle 2) + the commission rate."""
    _check_owner(db, user, partner_id)
    settings = get_settings()
    partner = db.get(Partner, partner_id) if partner_id else None
    return {
        "commission_rate_pct": settings.commission_rate_pct,
        "commission_vat_pct": settings.commission_vat_pct,
        "vat_regime": partner.vat_regime if partner else "assujetti",
        "legal_form": partner.legal_form if partner else None,
        "default_address": partner.address if partner else None,
        "languages": list(partner.languages or []) if partner else ["fr", "en", "es"],
        "contact_email": partner.contact_email if partner else settings.newhere_contact_email,
        "partner_name": partner.name if partner else "New Here",
    }


# ---- assist (writing aid + translation) ------------------------------------------------------


def assist_describe(kind: str, keywords: str) -> dict[str, str]:
    """Writing aid: a short FR description from a few keywords, plus EN/ES drafts to review."""
    from app.providers.llm import get_llm_provider

    if kind not in KINDS:
        raise problem("invalid_offer_kind")
    words = " ".join(keywords.split())[:200]
    if not words:
        raise problem("invalid_offer_draft", "Give a few keywords.")
    llm = get_llm_provider()
    fr = llm.describe_offer(kind, words)
    return {"fr": fr, "en": llm.translate(fr, "en"), "es": llm.translate(fr, "es")}


def assist_translate(text: str) -> dict[str, str]:
    from app.providers.llm import get_llm_provider

    text = text.strip()
    if not text:
        return {"en": "", "es": ""}
    llm = get_llm_provider()
    return {"en": llm.translate(text, "en"), "es": llm.translate(text, "es")}


# ---- submit ----------------------------------------------------------------------------------


def _cents(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        amount = round(float(str(value).replace(",", ".")) * 100)
    except ValueError:
        raise problem("invalid_offer_draft", f"Invalid amount: {value}") from None
    if amount < 0:
        raise problem("invalid_offer_draft", "Amounts cannot be negative.")
    return amount


def _int(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        raise problem("invalid_offer_draft", f"Invalid number: {value}") from None


def _local_dt(db: Session, city_id: uuid.UUID, day: str, at: str | None) -> datetime:
    """A wall-clock date/time typed by the partner, in the city's timezone, as UTC."""
    city = db.get(City, city_id)
    tz = ZoneInfo(city.timezone) if city and city.timezone else UTC
    try:
        d = date.fromisoformat(day)
        t = time.fromisoformat(at) if at else time(0, 0)
    except ValueError:
        raise problem("invalid_offer_draft", "Invalid date or time.") from None
    return datetime.combine(d, t, tzinfo=tz).astimezone(UTC)


def missing_fields(state: dict) -> list[str]:
    """Only the essentials block (spec principle 4): type, title, a price when paid, the
    practical minimum an event needs to exist (date, category), and the attestation."""
    kind = state.get("type")
    missing = []
    if kind not in KINDS:
        return ["type"]
    if not (state.get("title") or "").strip():
        missing.append("title")
    payment = "onsite" if kind == "deal" else state.get("payment") or "free"
    if kind == "deal":
        if not (state.get("discount") or "").strip():
            missing.append("discount")
    elif payment in ("app", "onsite") and not _cents(state.get("price")):
        missing.append("price")
    if kind in EVENT_KINDS:
        if not state.get("date"):
            missing.append("date")
        if not state.get("category"):
            missing.append("category")
    if not state.get("attested"):
        missing.append("attested")
    return missing


def _vat(state: dict) -> str | None:
    if not state.get("vat_override"):
        return None
    rate = state.get("vat_rate") or "none"
    if rate not in VAT_RATES:
        raise problem("invalid_offer_draft", "Unknown VAT rate.")
    return rate


def _translations(db: Session, entity_type: str, entity_id: uuid.UUID, desc: dict) -> None:
    """The EN/ES descriptions the partner reviewed are kept as human translations (ADR-022)."""
    from app.services.translations import set_human_translation

    for locale in ("en", "es"):
        text = (desc.get(locale) or "").strip()
        if text:
            set_human_translation(db, entity_type, entity_id, "description", locale, text)


def _photo(
    db: Session, user: CurrentUser, entity_type: str, entity_id: uuid.UUID, url: str | None
) -> None:
    if url:
        from app.services.images import attach_image

        attach_image(db, user, entity_type, entity_id, url, is_cover=True)


def _submit_event(db: Session, user: CurrentUser, draft: OfferDraft, s: dict) -> Event:
    from app.schemas.event import EventCreate, OccurrenceInput
    from app.services.events import create_event

    kind = s["type"]
    payment = s.get("payment") or "free"
    if payment not in PAYMENT_MODES:
        raise problem("invalid_offer_draft", "Unknown payment mode.")
    start = _local_dt(db, draft.city_id, s["date"], s.get("time"))
    sessions = _int(s.get("sessions")) or 1 if kind == "course" else 1
    occurrences = None
    recurrence = "none"
    if kind == "course" and sessions > 1:
        occurrences = [
            OccurrenceInput(start_at=start + timedelta(weeks=i)) for i in range(min(sessions, 52))
        ]
    elif kind == "event":
        recurrence = RECURRENCE.get(s.get("recurrence") or "once", "none")
    price = _cents(s.get("price"))
    paid_in_app = payment == "app"
    tags = [k.strip() for k in (s.get("keywords") or "").split(",") if k.strip()][:10]
    body = EventCreate(
        title=s["title"].strip()[:MAX_TITLE],
        description=(s.get("desc") or {}).get("fr") or None,
        partner_id=draft.partner_id,
        city_id=draft.city_id,
        category_slugs=[s["category"]],
        primary_category_slug=s["category"],
        tags=tags,
        languages=[s["course_language"]] if kind == "course" and s.get("course_language") else [],
        venue_name=None,
        address=(s.get("place") or "").strip() or None,
        is_free=not paid_in_app,  # « sur place »: registered in the app, paid at the door
        price_cents=price if payment != "free" else None,
        currency="eur" if payment != "free" else None,
        recurrence_type=recurrence,
        start_at=None if occurrences else start,
        occurrences=occurrences,
        capacity=_int(s.get("seats")),
        status="published",  # clamped to pending_review for a partner (ADR-072)
    )
    event = create_event(db, user, body)
    event.kind = kind
    event.payment_mode = payment
    event.vat_rate = _vat(s)
    event.attested_at = datetime.now(UTC)
    event.details = {
        k: s.get(k)
        for k in ("sessions", "level", "course_language")
        if kind == "course" and s.get(k) not in (None, "")
    }
    if paid_in_app:
        for i, t in enumerate(s.get("tariffs") or []):
            t_price = _cents(t.get("price"))
            if not (t.get("name") or "").strip() or t_price is None:
                continue
            event.tariffs.append(
                EventTariff(
                    name=t["name"].strip()[:40],
                    price_cents=t_price,
                    starts_at=_local_dt(db, draft.city_id, t["starts"], None)
                    if t.get("starts")
                    else None,
                    ends_at=_local_dt(db, draft.city_id, t["ends"], "23:59")
                    if t.get("ends")
                    else None,
                    sort_order=i,
                )
            )
    db.flush()
    _translations(db, "event", event.id, s.get("desc") or {})
    _photo(db, user, "event", event.id, s.get("photo_url"))
    return event


def _submit_offer(db: Session, user: CurrentUser, draft: OfferDraft, s: dict) -> Offer:
    from app.schemas.offer import OfferCreate
    from app.services.offers import create_offer

    kind = s["type"]
    payment = "onsite" if kind == "deal" else s.get("payment") or "free"
    if payment not in PAYMENT_MODES:
        raise problem("invalid_offer_draft", "Unknown payment mode.")
    price = _cents(s.get("price")) if payment != "free" else None
    price_max = _cents(s.get("price_max")) if price is not None else None
    if price_max is not None and price is not None and price_max <= price:
        raise problem("invalid_offer_draft", "The top of the range must exceed the price.")
    valid_until = (
        _local_dt(db, draft.city_id, s["valid_until"], "23:59") if s.get("valid_until") else None
    )
    body = OfferCreate(
        partner_id=draft.partner_id,
        city_id=draft.city_id,
        title=s["title"].strip()[:MAX_TITLE],
        description=(s.get("desc") or {}).get("fr") or None,
        offer_type="local_promotion" if kind == "deal" else "partner_service",
        price_cents=price,
        gift_text=(s.get("discount") or "").strip() or None if kind == "deal" else None,
        ends_at=valid_until,
        status="published",  # clamped to pending_review for a partner (ADR-072)
    )
    offer = create_offer(db, user, body)
    offer.kind = kind
    offer.payment_mode = payment
    offer.price_max_cents = price_max
    offer.vat_rate = _vat(s)
    offer.attested_at = datetime.now(UTC)
    if kind == "service":
        offer.details = {
            "mode": s.get("service_mode") or "onsite",
            "duration_min": _int(s.get("duration")),
            "address": (s.get("place") or "").strip() or None,
        }
    elif kind == "product":
        offer.details = {
            "variants": [
                {"name": v.get("name", "").strip()[:40], "stock": _int(v.get("stock")) or 0}
                for v in s.get("variants") or []
                if (v.get("name") or "").strip()
            ],
            "delivery": s.get("delivery") or "pickup",
        }
    else:  # deal
        offer.details = {
            "conditions": (s.get("conditions") or "").strip() or None,
            "address": (s.get("place") or "").strip() or None,
        }
    db.flush()
    _translations(db, "offer", offer.id, s.get("desc") or {})
    _photo(db, user, "offer", offer.id, s.get("photo_url"))
    return offer


def submit_draft(db: Session, user: CurrentUser, draft_id: uuid.UUID) -> dict:
    draft = get_draft(db, user, draft_id)
    if draft.status != "draft":
        raise problem("draft_already_submitted")
    state = draft.state or {}
    missing = missing_fields(state)
    if missing:
        raise problem("offer_draft_incomplete", f"Missing: {', '.join(missing)}")
    if state["type"] in EVENT_KINDS:
        event = _submit_event(db, user, draft, state)
        result = {
            "entity_type": "event",
            "id": event.id,
            "slug": event.slug,
            "status": event.status,
        }
    else:
        offer = _submit_offer(db, user, draft, state)
        result = {"entity_type": "offer", "id": offer.id, "slug": None, "status": offer.status}
    draft.status = "submitted"
    draft.result_type = result["entity_type"]
    draft.result_id = result["id"]
    draft.submitted_at = datetime.now(UTC)
    db.flush()
    logger.info(
        "offer_draft_submitted",
        extra={
            "extra_fields": {"draft_id": str(draft.id), **{k: str(v) for k, v in result.items()}}
        },
    )
    return result
