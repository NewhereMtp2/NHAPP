"""Exhaustive DEMO seeder — one command to populate every DB state typology for a live demo.

Creates real, login-able accounts (password "coucou") in GoTrue, then seeds the full spread:
roles, partners + profiles, free/paid/recurring/first-party/scraped events, registrations,
a sold-out date, a past event with checked-in attendees, reciprocal matches + a pending intent,
offers (discount/gift/affiliate/first-party) with redemptions, promo codes, subscriptions in
every state (active / semiannual / cancelling / none / anonymized), notifications, a moderation
report and a pending partner invitation.

Re-runnable (idempotent on natural keys: email / slug / code). Needs the stack up:

    make up-full        # Postgres + GoTrue (+ MinIO/Mailpit/Qdrant)
    make migrate
    make seed-demo      # or: cd backend && .venv/bin/python -m app.db.seed_demo

Accounts (all password "coucou"): admin@newhere.fr, user1..user5@user.com, partner1..3@partner.com.
See DEMO.md (generated context) for the per-account states.

If GoTrue is unreachable the script still seeds the DB (accounts get a derived auth id and a
warning is printed — they just won't be able to log in until re-run with GoTrue up).
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.seed import (
    _AUTH_NS,
    _seed_opendatasoft_source,
    seed_categories,
    seed_city,
)
from app.db.session import SessionLocal
from app.models.category import Category
from app.models.city import City
from app.models.event import Event, EventCategory, EventOccurrence, Image
from app.models.invitation import PartnerInvitation
from app.models.moderation import UserReport
from app.models.notification import Notification, NotificationPreference
from app.models.offer import Offer, OfferRedemption
from app.models.organization import Organization, OrganizationMember, Partner
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.promo import PromoCode
from app.models.source import ScrapedEvent, Source
from app.models.subscription import Subscription
from app.models.user import User, UserProfile, UserRole
from app.schemas.profile import ProfileUpdate
from app.services.matching import create_intent_for_participant
from app.services.occurrences import new_checkin_code
from app.services.profile import update_profile

PASSWORD = "coucou"


# ─────────────────────────── GoTrue account creation ───────────────────────────
def _gotrue_signup(gotrue_url: str, email: str) -> None:
    """Best-effort: create the GoTrue account (dev autoconfirm). Already-exists / GoTrue-down are
    swallowed; the auth id is resolved from auth.users afterwards."""
    body = json.dumps({"email": email, "password": PASSWORD}).encode()
    req = urllib.request.Request(
        f"{gotrue_url.rstrip('/')}/signup",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=5)  # noqa: S310 (dev-only localhost)
    except urllib.error.HTTPError:
        pass  # 422 "User already registered" on a re-run — fine
    except urllib.error.URLError as exc:
        print(f"  ! GoTrue unreachable ({exc}); {email} won't be log-in-able until re-run.")


def _auth_id(db: Session, email: str) -> uuid.UUID:
    """The GoTrue user id for this email (links public.users.auth_user_id). Falls back to a
    deterministic id if GoTrue/auth.users isn't available (DB-only seeding)."""
    try:
        row = db.execute(text("SELECT id FROM auth.users WHERE email = :e"), {"e": email}).first()
        if row:
            return uuid.UUID(str(row[0]))
    except Exception:  # auth schema absent (e.g. tests) — derive a stable id
        pass
    return uuid.uuid5(_AUTH_NS, email)


def ensure_account(
    db: Session, gotrue_url: str, city: City, email: str, name: str, locale: str = "fr"
) -> User:
    """Create the GoTrue login + the local public.users row (+ profile + prefs). Idempotent."""
    _gotrue_signup(gotrue_url, email)
    auth_id = _auth_id(db, email)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(
            auth_user_id=auth_id,
            email=email,
            display_name=name,
            city_id=city.id,
            locale=locale,
            status="active",
        )
        db.add(user)
        db.flush()
    else:
        user.auth_user_id = auth_id  # keep linked to the (possibly new) GoTrue account
        user.display_name, user.city_id, user.status = name, city.id, "active"
    if db.get(UserProfile, user.id) is None:
        db.add(UserProfile(user_id=user.id))
    if db.get(NotificationPreference, user.id) is None:
        db.add(NotificationPreference(user_id=user.id))
    db.flush()
    return user


def grant_role(db: Session, user: User, role: str, city_id: uuid.UUID | None = None) -> None:
    exists = db.execute(
        select(UserRole).where(
            UserRole.user_id == user.id, UserRole.role == role, UserRole.city_id == city_id
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(UserRole(user_id=user.id, role=role, city_id=city_id))
        db.flush()


# ─────────────────────────── Subscriptions ───────────────────────────
def set_subscription(
    db: Session,
    user: User,
    plan: str,
    *,
    status: str = "active",
    cancel_at_period_end: bool = False,
    days_left: int = 24,
) -> None:
    sub = db.execute(
        select(Subscription).where(Subscription.user_id == user.id)
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if sub is None:
        sub = Subscription(user_id=user.id, plan=plan)
        db.add(sub)
    sub.plan = plan
    sub.status = status
    sub.stripe_customer_id = f"cus_demo_{user.email.split('@')[0]}"
    sub.stripe_subscription_id = f"sub_demo_{user.email.split('@')[0]}"
    sub.current_period_start = now - timedelta(days=6)
    sub.current_period_end = now + timedelta(days=days_left)
    sub.cancel_at_period_end = cancel_at_period_end
    sub.canceled_at = now if cancel_at_period_end else None
    db.flush()


# ─────────────────────────── Partners ───────────────────────────
def ensure_partner(
    db: Session,
    city: City,
    owner: User,
    *,
    org_name: str,
    partner_name: str,
    description: str | None = None,
    address: str | None = None,
    logo_url: str | None = None,
    website_url: str | None = None,
    instagram: str | None = None,
) -> Partner:
    org = db.execute(select(Organization).where(Organization.name == org_name)).scalar_one_or_none()
    if org is None:
        org = Organization(name=org_name, type="partner")
        db.add(org)
        db.flush()
    if (
        db.execute(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == org.id,
                OrganizationMember.user_id == owner.id,
            )
        ).scalar_one_or_none()
        is None
    ):
        db.add(OrganizationMember(organization_id=org.id, user_id=owner.id, role="partner_admin"))
        db.flush()
    partner = db.execute(
        select(Partner).where(Partner.organization_id == org.id)
    ).scalar_one_or_none()
    if partner is None:
        partner = Partner(organization_id=org.id, city_id=city.id, name=partner_name)
        db.add(partner)
    partner.name = partner_name
    partner.description = description
    partner.address = address
    partner.logo_url = logo_url
    partner.website_url = website_url
    partner.instagram = instagram
    partner.status = "active"
    db.flush()
    return partner


# ─────────────────────────── Events ───────────────────────────
def ensure_event(
    db: Session,
    city: City,
    *,
    slug: str,
    title: str,
    description: str,
    category_slugs: list[str],
    partner_id: uuid.UUID | None = None,
    is_free: bool = True,
    price_cents: int | None = None,
    member_discount_pct: int | None = None,
    is_featured: bool = False,
    status: str = "published",
    recurrence_type: str = "none",
    cover_url: str | None = None,
) -> Event:
    event = db.execute(select(Event).where(Event.slug == slug)).scalar_one_or_none()
    if event is None:
        event = Event(city_id=city.id, slug=slug, title=title)
        db.add(event)
        db.flush()
    event.partner_id = partner_id
    event.title = title
    event.description = description
    event.source_locale = "fr"
    event.languages = ["fr"]
    event.venue_name = "Montpellier"
    event.is_free = is_free
    event.price_cents = None if is_free else price_cents
    event.currency = None if is_free else "eur"
    event.member_discount_pct = None if is_free else member_discount_pct
    event.recurrence_type = recurrence_type
    event.status = status
    event.is_featured = is_featured
    event.source_type = "manual"
    event.published_at = datetime.now(UTC) if status == "published" else None
    # categories (clear + re-add by slug)
    cats = {
        c.slug: c
        for c in db.execute(select(Category).where(Category.slug.in_(category_slugs))).scalars()
    }
    db.execute(delete(EventCategory).where(EventCategory.event_id == event.id))
    for i, cslug in enumerate(category_slugs):
        if cslug in cats:
            db.add(EventCategory(event_id=event.id, category_id=cats[cslug].id, is_primary=i == 0))
    if (
        cover_url
        and db.execute(
            select(Image).where(Image.entity_type == "event", Image.entity_id == event.id)
        ).first()
        is None
    ):
        db.add(
            Image(
                entity_type="event", entity_id=event.id, url=cover_url, is_cover=True, sort_order=0
            )
        )
    db.flush()
    return event


def ensure_occurrence(
    db: Session, event: Event, start_at: datetime, *, capacity: int | None = 50
) -> EventOccurrence:
    """One occurrence per demo event, reused across runs (keyed by event, not by the now-relative
    start_at) and re-anchored each run — keeps re-seeding idempotent while past/upcoming dates
    stay relative to today."""
    occ = (
        db.execute(
            select(EventOccurrence)
            .where(EventOccurrence.event_id == event.id)
            .order_by(EventOccurrence.start_at)
        )
        .scalars()
        .first()
    )
    if occ is None:
        occ = EventOccurrence(
            event_id=event.id, checkin_code=new_checkin_code(), status="scheduled"
        )
        db.add(occ)
    occ.start_at = start_at
    occ.end_at = start_at + timedelta(hours=2)
    occ.capacity = capacity
    db.flush()
    return occ


def ensure_participant(
    db: Session,
    occ: EventOccurrence,
    user: User,
    *,
    attended: bool = False,
    matchable: bool = True,
    access: str = "free",
    rating: int | None = None,
) -> EventParticipant:
    p = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == occ.id, EventParticipant.user_id == user.id
        )
    ).scalar_one_or_none()
    if p is None:
        p = EventParticipant(
            occurrence_id=occ.id,
            user_id=user.id,
            display_name=user.display_name,
            email=user.email,
            access=access,
        )
        db.add(p)
    p.is_matchable = matchable
    p.status = "registered"
    p.attendance_status = "attended" if attended else "registered"
    p.checked_in_at = datetime.now(UTC) if attended else None
    p.checkin_method = "qr" if attended else None
    if rating is not None:
        p.event_rating = rating
        p.event_rating_comment = "Super soirée !"
    db.flush()
    return p


# ─────────────────────────── Offers / promos ───────────────────────────
def ensure_offer(
    db: Session,
    city: City,
    *,
    title: str,
    description: str,
    offer_type: str,
    partner_id: uuid.UUID | None = None,
    discount_pct: int | None = None,
    gift_text: str | None = None,
    is_featured: bool = False,
    ends_in_days: int | None = 30,
) -> Offer:
    offer = db.execute(select(Offer).where(Offer.title == title)).scalar_one_or_none()
    if offer is None:
        offer = Offer(city_id=city.id, title=title)
        db.add(offer)
    offer.partner_id = partner_id
    offer.description = description
    offer.source_locale = "fr"
    offer.offer_type = offer_type
    offer.discount_pct = discount_pct
    offer.gift_text = gift_text
    offer.is_featured = is_featured
    offer.status = "published"
    offer.published_at = datetime.now(UTC)
    offer.ends_at = (datetime.now(UTC) + timedelta(days=ends_in_days)) if ends_in_days else None
    db.flush()
    return offer


def redeem(
    db: Session, offer: Offer, user: User, times: int = 1, rating: int | None = None
) -> None:
    r = db.execute(
        select(OfferRedemption).where(
            OfferRedemption.offer_id == offer.id, OfferRedemption.user_id == user.id
        )
    ).scalar_one_or_none()
    if r is None:
        r = OfferRedemption(offer_id=offer.id, user_id=user.id, status="redeemed")
        db.add(r)
    r.times_used = times
    r.redeemed_at = datetime.now(UTC)
    if rating is not None:
        r.rating = rating
        r.comment = "Très bon plan."
    db.flush()


def ensure_promo(
    db: Session,
    city: City,
    *,
    code: str,
    kind: str,
    discount_type: str,
    discount_value: int,
    owner_partner_id: uuid.UUID | None = None,
    event_id: uuid.UUID | None = None,
    currency: str | None = None,
    max_uses: int | None = None,
    created_by: uuid.UUID | None = None,
) -> PromoCode:
    promo = db.execute(select(PromoCode).where(PromoCode.code == code)).scalar_one_or_none()
    if promo is None:
        promo = PromoCode(code=code, kind=kind)
        db.add(promo)
    promo.kind = kind
    promo.owner_partner_id = owner_partner_id
    promo.city_id = city.id
    promo.discount_type = discount_type
    promo.discount_value = discount_value
    promo.currency = currency
    promo.event_id = event_id
    promo.max_uses = max_uses
    promo.stripe_coupon_id = f"co_demo_{code.lower()}"  # mirrored coupon (stub)
    promo.status = "active"
    promo.created_by = created_by
    db.flush()
    return promo


def notify(db: Session, user: User, *, type_: str, title: str, body: str) -> None:
    if (
        db.execute(
            select(Notification).where(Notification.user_id == user.id, Notification.type == type_)
        ).first()
        is None
    ):
        db.add(
            Notification(
                user_id=user.id,
                type=type_,
                channel="email",
                status="sent",
                title=title,
                body=body,
                sent_at=datetime.now(UTC),
            )
        )
        db.flush()


# ─────────────────────────── Orchestrator ───────────────────────────
def seed_demo(db: Session) -> None:
    settings = get_settings()
    gotrue = settings.gotrue_url
    city = seed_city(db)
    seed_categories(db)
    now = datetime.now(UTC)

    print("• Accounts (GoTrue + profiles)…")
    admin = ensure_account(db, gotrue, city, "admin@newhere.fr", "Admin Démo")
    grant_role(db, admin, "super_admin", None)

    u1 = ensure_account(db, gotrue, city, "user1@user.com", "Camille Martin")
    u2 = ensure_account(db, gotrue, city, "user2@user.com", "Léo Bernard")
    u3 = ensure_account(db, gotrue, city, "user3@user.com", "Yasmine Aydin")
    u4 = ensure_account(db, gotrue, city, "user4@user.com", "Tom Klein")
    u5 = ensure_account(db, gotrue, city, "user5@user.com", "Nadia Costa")

    p1 = ensure_account(db, gotrue, city, "partner1@partner.com", "Café Riche")
    p2 = ensure_account(db, gotrue, city, "partner2@partner.com", "MO.CO")
    p3 = ensure_account(db, gotrue, city, "partner3@partner.com", "Les Halles")

    # Rich member profiles (interests/categories/contacts → match reveal, recommendations).
    update_profile(
        db,
        u1,
        ProfileUpdate(
            bio="Arrivée de Lyon en avril. Fan de jazz et de vin nature.",
            avatar_url="https://i.pravatar.cc/200?img=47",
            interests=["jazz", "vin nature", "running"],
            spoken_languages=["fr", "en"],
            preferred_category_slugs=["concert", "food", "sport"],
            social_visibility="matches_only",
            phone="+33611111111",
            whatsapp="+33611111111",
            instagram="@camille",
        ),
    )
    update_profile(
        db,
        u2,
        ProfileUpdate(
            bio="Dev nomade, toujours partant pour un café.",
            avatar_url="https://i.pravatar.cc/200?img=12",
            interests=["tech", "running"],
            spoken_languages=["fr", "en", "es"],
            preferred_category_slugs=["tech", "sport"],
            social_visibility="matches_only",
            telegram="@leo",
        ),
    )
    update_profile(
        db,
        u3,
        ProfileUpdate(
            bio="Illustratrice, nouvelle à Montpellier.",
            avatar_url="https://i.pravatar.cc/200?img=32",
            interests=["art", "food"],
            preferred_category_slugs=["art", "food"],
            social_visibility="matches_only",
            instagram="@yas.draws",
        ),
    )

    print("• Subscriptions (active / semiannual / cancelling / none)…")
    set_subscription(db, u1, "monthly")
    set_subscription(db, u2, "semiannual", days_left=150)
    set_subscription(db, u3, "monthly")
    set_subscription(db, u4, "monthly", cancel_at_period_end=True, days_left=12)
    # u5: no subscription → gated paywall demo.

    print("• Partners + profiles…")
    cafe = ensure_partner(
        db,
        city,
        p1,
        org_name="Café Riche",
        partner_name="Café Riche",
        description="Bar à vins nature & petite restauration, Place de la Comédie.",
        address="2 Place de la Comédie, Montpellier",
        logo_url="https://i.pravatar.cc/200?img=5",
        website_url="https://cafe-riche.example",
        instagram="@caferiche",
    )
    moco = ensure_partner(
        db,
        city,
        p2,
        org_name="MO.CO",
        partner_name="MO.CO",
        description="Centre d'art contemporain.",
        address="13 Rue de la République, Montpellier",
    )
    ensure_partner(
        db,
        city,
        p3,
        org_name="Les Halles Castellane",
        partner_name="Les Halles Castellane",
        description="Marché couvert, producteurs locaux.",
    )

    print("• Events (free / paid / recurring / first-party / sold-out / past)…")
    # Past free event with checked-in attendees → matching + connections + ratings.
    past = ensure_event(
        db,
        city,
        slug="demo-soiree-jazz",
        title="Soirée jazz au Café Riche",
        description="Une soirée jazz intimiste (événement passé pour la démo matching).",
        category_slugs=["concert", "food"],
        partner_id=cafe.id,
        is_free=True,
        cover_url="https://picsum.photos/seed/jazz/640/360",
    )
    past_occ = ensure_occurrence(db, past, now - timedelta(days=3))

    # Upcoming free event with a registration.
    picnic = ensure_event(
        db,
        city,
        slug="demo-pique-nique",
        title="Pique-nique au Peyrou",
        description="Pique-nique convivial pour rencontrer du monde.",
        category_slugs=["outdoor", "networking"],
        partner_id=cafe.id,
        is_free=True,
        cover_url="https://picsum.photos/seed/peyrou/640/360",
    )
    picnic_occ = ensure_occurrence(db, picnic, now + timedelta(days=6))

    # Upcoming paid event with a member discount + a paid attendee.
    wine = ensure_event(
        db,
        city,
        slug="demo-degustation-vin",
        title="Dégustation vin nature",
        description="Dégustation guidée de vins naturels.",
        category_slugs=["food"],
        partner_id=cafe.id,
        is_free=False,
        price_cents=2200,
        member_discount_pct=20,
        cover_url="https://picsum.photos/seed/wine/640/360",
    )
    wine_occ = ensure_occurrence(db, wine, now + timedelta(days=10))

    # Sold-out occurrence (capacity 2, filled).
    soldout = ensure_event(
        db,
        city,
        slug="demo-atelier-complet",
        title="Atelier peinture (complet)",
        description="Petit atelier — complet, pour montrer l'état sold-out.",
        category_slugs=["art", "family"],
        partner_id=moco.id,
        is_free=True,
    )
    soldout_occ = ensure_occurrence(db, soldout, now + timedelta(days=8), capacity=2)

    # Recurring + first-party (NewHere) featured event.
    running = ensure_event(
        db,
        city,
        slug="demo-running-hebdo",
        title="Running hebdomadaire",
        description="Sortie running chaque semaine, tous niveaux.",
        category_slugs=["sport", "outdoor"],
        partner_id=None,
        is_free=True,
        is_featured=True,
        recurrence_type="weekly",
    )
    ensure_occurrence(db, running, now + timedelta(days=2))
    welcome = ensure_event(
        db,
        city,
        slug="demo-welcome-drinks",
        title="NewHere Welcome Drinks",
        description="Verre de bienvenue offert par NewHere aux nouveaux arrivants.",
        category_slugs=["networking"],
        partner_id=None,
        is_free=True,
        is_featured=True,
        cover_url="https://picsum.photos/seed/welcome/640/360",
    )
    ensure_occurrence(db, welcome, now + timedelta(days=4))

    # MO.CO draft (unpublished) — back-office state.
    ensure_event(
        db,
        city,
        slug="demo-expo-brouillon",
        title="Expo (brouillon)",
        description="Exposition en préparation.",
        category_slugs=["art"],
        partner_id=moco.id,
        is_free=False,
        price_cents=1200,
        status="draft",
    )

    print("• Registrations / attendance / paid order / sold-out fill…")
    # Past: u1, u2, u3 attended + matchable; u1 rated it.
    ensure_participant(db, past_occ, u1, attended=True, matchable=True, rating=5)
    ensure_participant(db, past_occ, u2, attended=True, matchable=True)
    ensure_participant(db, past_occ, u3, attended=True, matchable=True)
    # Upcoming free: u1 registered.
    ensure_participant(db, picnic_occ, u1, attended=False, matchable=True)
    # Sold-out: fill capacity (u4, u5).
    ensure_participant(db, soldout_occ, u4, attended=False, matchable=False)
    ensure_participant(db, soldout_occ, u5, attended=False, matchable=False)
    # Paid: u3 bought a ticket → paid order + paid participant.
    paid_p = ensure_participant(db, wine_occ, u3, attended=False, matchable=True, access="paid")
    if db.execute(select(EventOrder).where(EventOrder.participant_id == paid_p.id)).first() is None:
        db.add(
            EventOrder(
                user_id=u3.id,
                occurrence_id=wine_occ.id,
                participant_id=paid_p.id,
                holder_name=u3.display_name,
                match_opt_in=True,
                status="paid",
                amount_cents=1760,
                currency="eur",  # 2200 − 20% member discount
                stripe_checkout_session_id="cs_demo_wine",
            )
        )
        db.flush()

    print("• Matches (reciprocal connection + a pending intent)…")
    me1 = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == past_occ.id, EventParticipant.user_id == u1.id
        )
    ).scalar_one()
    me2 = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == past_occ.id, EventParticipant.user_id == u2.id
        )
    ).scalar_one()
    me3 = db.execute(
        select(EventParticipant).where(
            EventParticipant.occurrence_id == past_occ.id, EventParticipant.user_id == u3.id
        )
    ).scalar_one()
    # u1 ↔ u2 reciprocal → a connection with revealed contacts.
    create_intent_for_participant(db, me1, me2.id, "friend")
    create_intent_for_participant(db, me2, me1.id, "pro")
    # u1 → u3 one-way (pending; shows on u1's matching screen as "Fait", awaiting u3).
    create_intent_for_participant(db, me1, me3.id, "friend")

    print("• Offers + redemptions…")
    promo_offer = ensure_offer(
        db,
        city,
        title="−15% + café offert au Café Riche",
        offer_type="local_promotion",
        description="15% sur l'addition et un café offert sur présentation de l'app.",
        partner_id=cafe.id,
        discount_pct=15,
        gift_text="un café offert",
        is_featured=True,
    )
    redeem(db, promo_offer, u1, times=3, rating=5)
    ensure_offer(
        db,
        city,
        title="Cours de dégustation — Café Riche",
        offer_type="partner_service",
        description="Atelier d'initiation aux vins naturels.",
        partner_id=cafe.id,
    )
    ensure_offer(
        db,
        city,
        title="MO.CO — billet partenaire",
        offer_type="affiliate_link",
        description="Tarif réduit sur la billetterie partenaire.",
        partner_id=moco.id,
    )
    ensure_offer(
        db,
        city,
        title="NewHere — pack nouveaux arrivants",
        offer_type="local_promotion",
        description="Avantages offerts par NewHere.",
        partner_id=None,
        discount_pct=10,
        is_featured=True,
        ends_in_days=None,  # no end date
    )

    print("• Promo codes (subscription + event coupons)…")
    ensure_promo(
        db,
        city,
        code="CAFE20",
        kind="account_signup",
        discount_type="percent",
        discount_value=20,
        owner_partner_id=cafe.id,
        max_uses=1,
        created_by=p1.id,
    )
    ensure_promo(
        db,
        city,
        code="VIN5",
        kind="event_payment",
        discount_type="amount",
        discount_value=500,
        currency="eur",
        owner_partner_id=cafe.id,
        event_id=wine.id,
        max_uses=50,
        created_by=p1.id,
    )
    ensure_promo(
        db,
        city,
        code="FETE10",
        kind="event_payment",
        discount_type="percent",
        discount_value=10,
        event_id=wine.id,
        created_by=admin.id,
    )

    print("• Notifications, moderation report, pending invitation, scraped events…")
    notify(db, u1, type_="match", title="Nouvelle connexion", body="Léo et toi êtes connecté·es.")
    notify(db, u1, type_="event_recommendation", title="Pour toi", body="Dégustation vin nature.")
    notify(
        db,
        u3,
        type_="ticket_confirmation",
        title="Billet confirmé",
        body="Ton billet pour la Dégustation vin nature.",
    )

    # Moderation: u4 reports u5 → admin queue.
    if (
        db.execute(
            select(UserReport).where(
                UserReport.reporter_id == u4.id, UserReport.reported_user_id == u5.id
            )
        ).first()
        is None
    ):
        db.add(
            UserReport(
                reporter_id=u4.id,
                reported_user_id=u5.id,
                reason="spam",
                details="Messages non sollicités.",
                status="open",
            )
        )
        db.flush()

    # Pending partner invitation for Café Riche's org (onboarding state).
    if (
        db.execute(
            select(PartnerInvitation).where(PartnerInvitation.token == "demo-invite-cafe")
        ).first()
        is None
    ):
        db.add(
            PartnerInvitation(
                organization_id=cafe.organization_id,
                partner_id=cafe.id,
                email="recrue@partner.com",
                role="partner_member",
                token="demo-invite-cafe",
                status="pending",
                invited_by=admin.id,
                expires_at=now + timedelta(days=14),
            )
        )
        db.flush()

    # Scraped events: one pending review + one approved (links to the running event).
    src = db.execute(
        select(Source).where(Source.name == "Démo — source scrappée")
    ).scalar_one_or_none()
    if src is None:
        src = Source(
            name="Démo — source scrappée",
            type="scraper",
            adapter_key="fixture_scraper",
            city_id=city.id,
            config={},
            schedule=None,
            is_active=True,
        )
        db.add(src)
        db.flush()
    if (
        db.execute(
            select(ScrapedEvent).where(
                ScrapedEvent.source_url == "https://demo.example/scrap/pending"
            )
        ).first()
        is None
    ):
        db.add(
            ScrapedEvent(
                source_id=src.id,
                source_url="https://demo.example/scrap/pending",
                raw_title="Brocante du dimanche",
                raw_content="Grande brocante place de la Comédie.",
                extracted_json={"title": "Brocante du dimanche"},
                review_status="pending",
                duplicate_status="unique",
            )
        )
        db.flush()
    if (
        db.execute(
            select(ScrapedEvent).where(
                ScrapedEvent.source_url == "https://demo.example/scrap/approved"
            )
        ).first()
        is None
    ):
        db.add(
            ScrapedEvent(
                source_id=src.id,
                source_url="https://demo.example/scrap/approved",
                raw_title="Course du dimanche",
                raw_content="Course conviviale.",
                extracted_json={"title": "Course du dimanche"},
                review_status="approved",
                duplicate_status="unique",
                candidate_event_id=running.id,
                reviewed_at=now,
                reviewed_by=admin.id,
            )
        )
        db.flush()

    # Real `api` source (ADR-036): Occitanie "agenda des sorties" filtered to Montpellier. Its
    # back-office "run" does a real HTTP fetch → LLM structuring/categorization → dedup → review
    # queue (needs network + LLM_MODE=real). Idempotent upsert-by-name; safe to re-seed.
    _seed_opendatasoft_source(db, city)

    # Anonymized tombstone (RGPD deleted account) — retained accounting link, cannot log in.
    tomb = db.execute(select(User).where(User.email == "deleted@user.com")).scalar_one_or_none()
    if tomb is None:
        tomb = User(
            auth_user_id=uuid.uuid5(_AUTH_NS, "deleted@user.com"),
            email="deleted@user.com",
            display_name="Compte supprimé",
            city_id=city.id,
        )
        db.add(tomb)
        db.flush()
        db.add(UserProfile(user_id=tomb.id))
    tomb.status = "anonymized"
    tomb.deleted_at = now
    db.flush()


def main() -> None:
    db = SessionLocal()
    try:
        seed_demo(db)
        db.commit()
        print("\n✓ Demo data seeded. Accounts (password 'coucou'):")
        print("  admin@newhere.fr · user1..5@user.com · partner1..3@partner.com")
        print("  See DEMO.md for each account's state.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
