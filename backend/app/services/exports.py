"""Data exports, CSV and PDF, for admins (everything in their cities) and partners (their own
events and offers only) — ADR-103.

CSV is UTF-8 with a BOM and `;` separators, so Excel in French opens it straight away. PDF is a
plain landscape table written by hand (no PDF library: same choice as the QR PNG, ADR-101) with
the built-in Helvetica in WinAnsi encoding, which covers French and Spanish accents.

Every export is audit-logged: these files carry personal data (GDPR, ADR-015).
"""

from __future__ import annotations

import csv
import io
import uuid
from collections.abc import Callable, Iterable
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.errors import problem
from app.models.event import Event, EventOccurrence
from app.models.offer import Offer, OfferRedemption
from app.models.organization import Partner
from app.models.participant import EventParticipant
from app.models.payment import EventOrder
from app.models.user import User, UserProfile

Rows = tuple[list[str], list[list[Any]]]

ADMIN_DATASETS = ("members", "partners", "events", "participants", "orders", "offers")
PARTNER_DATASETS = ("events", "participants", "offers", "redemptions")
FORMATS = ("csv", "pdf")

TITLES = {
    "members": "Membres",
    "partners": "Partenaires",
    "events": "Événements",
    "participants": "Inscrits",
    "orders": "Paiements",
    "offers": "Services et produits",
    "redemptions": "Utilisations des offres",
}


def _d(value: datetime | None) -> str:
    return value.astimezone(UTC).strftime("%d/%m/%Y %H:%M") if value else ""


_STATUS = {
    "draft": "Brouillon",
    "pending_review": "En relecture",
    "published": "Publié",
    "rejected": "Refusé",
    "archived": "Archivé",
    "registered": "Inscrit",
    "cancelled": "Annulé",
    "attended": "Présent",
    "no_show": "Absent",
    "pending": "En attente",
    "paid": "Payé",
    "refunded": "Remboursé",
}


def _st(value: str | None) -> str:
    return _STATUS.get(value or "", value or "")


def _eur(cents: int | None) -> str:
    return f"{cents / 100:.2f}".replace(".", ",") if cents is not None else ""


# ---- datasets --------------------------------------------------------------------------------


def _events_filter(q, partner_id: uuid.UUID | None, city_ids: list[uuid.UUID] | None):  # type: ignore[no-untyped-def]
    if partner_id is not None:
        q = q.where(Event.partner_id == partner_id)
    if city_ids is not None:
        q = q.where(Event.city_id.in_(city_ids))
    return q


def members(db: Session, city_ids: list[uuid.UUID] | None, **_: Any) -> Rows:
    q = (
        select(User, UserProfile)
        .outerjoin(UserProfile, UserProfile.user_id == User.id)
        .where(User.status == "active")
        .order_by(User.created_at)
    )
    if city_ids is not None:
        q = q.where(User.city_id.in_(city_ids))
    head = ["Nom", "Email", "Inscrit le", "Langue", "Arrivée", "Situation", "Besoins"]
    rows = [
        [
            u.display_name,
            u.email,
            _d(u.created_at),
            u.locale,
            p.arrival_month.strftime("%m/%Y") if p and p.arrival_month else "",
            ", ".join(p.situations or []) if p else "",
            ", ".join(p.priority_needs or []) if p else "",
        ]
        for u, p in db.execute(q).all()
    ]
    return head, rows


def partners(db: Session, city_ids: list[uuid.UUID] | None, **_: Any) -> Rows:
    q = select(Partner).where(Partner.status != "archived").order_by(Partner.name)
    if city_ids is not None:
        q = q.where(Partner.city_id.in_(city_ids))
    head = ["Nom", "Forme", "TVA", "Email", "Téléphone", "Adresse", "Créé le"]
    rows = [
        [
            p.name,
            p.legal_form or "",
            p.vat_regime or "",
            p.contact_email or "",
            p.contact_phone or "",
            p.address or "",
            _d(p.created_at),
        ]
        for p in db.execute(q).scalars()
    ]
    return head, rows


def events(
    db: Session, city_ids: list[uuid.UUID] | None, partner_id: uuid.UUID | None = None, **_: Any
) -> Rows:
    registered = (
        select(func.count())
        .select_from(EventParticipant)
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .where(EventOccurrence.event_id == Event.id, EventParticipant.status == "registered")
        .scalar_subquery()
    )
    next_date = (
        select(func.min(EventOccurrence.start_at))
        .where(EventOccurrence.event_id == Event.id, EventOccurrence.start_at >= func.now())
        .scalar_subquery()
    )
    q = _events_filter(
        select(Event, Partner.name, registered, next_date)
        .outerjoin(Partner, Partner.id == Event.partner_id)
        .where(Event.source_type != "scraper")
        .order_by(Event.created_at.desc()),
        partner_id,
        city_ids,
    )
    head = ["Titre", "Organisateur", "Statut", "Prochaine date", "Prix (€)", "Inscrits"]
    rows = [
        [
            e.title,
            org or "New Here",
            _st(e.status),
            _d(nxt),
            "Gratuit" if e.is_free and not e.price_cents else _eur(e.price_cents),
            count or 0,
        ]
        for e, org, count, nxt in db.execute(q).all()
    ]
    return head, rows


def participants(
    db: Session,
    city_ids: list[uuid.UUID] | None,
    partner_id: uuid.UUID | None = None,
    event_id: uuid.UUID | None = None,
    **_: Any,
) -> Rows:
    q = _events_filter(
        select(EventParticipant, EventOccurrence.start_at, Event.title)
        .join(EventOccurrence, EventOccurrence.id == EventParticipant.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .order_by(EventOccurrence.start_at, EventParticipant.display_name),
        partner_id,
        city_ids,
    )
    if event_id is not None:
        q = q.where(Event.id == event_id)
    head = ["Événement", "Date", "Nom", "Email", "Accès", "Statut", "Présence", "Code"]
    rows = [
        [
            title,
            _d(start),
            p.display_name,
            p.email or "",
            "Payant" if p.access == "paid" else "Gratuit",
            _st(p.status),
            _st(p.attendance_status),
            p.qr_code or "",
        ]
        for p, start, title in db.execute(q).all()
    ]
    return head, rows


def orders(db: Session, city_ids: list[uuid.UUID] | None, **_: Any) -> Rows:
    q = _events_filter(
        select(EventOrder, Event.title)
        .join(EventOccurrence, EventOccurrence.id == EventOrder.occurrence_id)
        .join(Event, Event.id == EventOccurrence.event_id)
        .order_by(EventOrder.created_at.desc()),
        None,
        city_ids,
    )
    head = ["Date", "Événement", "Acheteur", "Email", "Montant (€)", "Statut", "Stripe"]
    rows = [
        [
            _d(o.created_at),
            title,
            o.holder_name or "",
            o.email or "",
            _eur(o.amount_cents),
            _st(o.status),
            o.stripe_payment_intent_id or "",
        ]
        for o, title in db.execute(q).all()
    ]
    return head, rows


def offers(
    db: Session, city_ids: list[uuid.UUID] | None, partner_id: uuid.UUID | None = None, **_: Any
) -> Rows:
    used = (
        select(func.coalesce(func.sum(OfferRedemption.times_used), 0))
        .where(OfferRedemption.offer_id == Offer.id)
        .scalar_subquery()
    )
    q = (
        select(Offer, Partner.name, used)
        .outerjoin(Partner, Partner.id == Offer.partner_id)
        .order_by(Offer.created_at.desc())
    )
    if partner_id is not None:
        q = q.where(Offer.partner_id == partner_id)
    if city_ids is not None:
        q = q.where(Offer.city_id.in_(city_ids))
    head = ["Titre", "Partenaire", "Type", "Statut", "Prix (€)", "Jusqu'à (€)", "Utilisations"]
    rows = [
        [
            o.title,
            org or "New Here",
            o.kind or o.offer_type,
            _st(o.status),
            _eur(o.price_cents),
            _eur(o.price_max_cents),
            n or 0,
        ]
        for o, org, n in db.execute(q).all()
    ]
    return head, rows


def redemptions(
    db: Session, city_ids: list[uuid.UUID] | None, partner_id: uuid.UUID | None = None, **_: Any
) -> Rows:
    q = (
        select(OfferRedemption, Offer.title, User.display_name, User.email)
        .join(Offer, Offer.id == OfferRedemption.offer_id)
        .join(User, User.id == OfferRedemption.user_id)
        .order_by(OfferRedemption.created_at.desc())
    )
    if partner_id is not None:
        q = q.where(Offer.partner_id == partner_id)
    if city_ids is not None:
        q = q.where(Offer.city_id.in_(city_ids))
    head = ["Offre", "Membre", "Email", "Date", "Utilisations", "Note"]
    rows = [
        [
            title,
            name,
            email,
            _d(r.redeemed_at or r.created_at),
            r.times_used,
            r.rating or "",
        ]
        for r, title, name, email in db.execute(q).all()
    ]
    return head, rows


_BUILDERS: dict[str, Callable[..., Rows]] = {
    "members": members,
    "partners": partners,
    "events": events,
    "participants": participants,
    "orders": orders,
    "offers": offers,
    "redemptions": redemptions,
}


# ---- formats ---------------------------------------------------------------------------------


def to_csv(head: list[str], rows: Iterable[list[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";", quoting=csv.QUOTE_MINIMAL)
    writer.writerow(head)
    for row in rows:
        # Neutralize spreadsheet formulas in user-typed text (CSV injection).
        writer.writerow(
            [f"'{c}" if isinstance(c, str) and c[:1] in ("=", "+", "-", "@") else c for c in row]
        )
    return ("﻿" + buf.getvalue()).encode("utf-8")


_PAGE_W, _PAGE_H = 842, 595  # A4 landscape, points
_MARGIN, _FONT, _LINE = 36, 8, 12


def _pdf_text(text: str) -> str:
    raw = text.encode("cp1252", errors="replace").decode("latin-1")
    return raw.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _fit(text: str, width: float) -> str:
    max_chars = max(3, int((width - 8) / (_FONT * 0.56)))
    return text if len(text) <= max_chars else text[: max_chars - 1] + "…"


def to_pdf(title: str, head: list[str], rows: list[list[Any]]) -> bytes:
    """A paginated table: title, generation date, header row, then the rows."""
    usable = _PAGE_W - 2 * _MARGIN
    col_w = usable / max(1, len(head))
    per_page = int((_PAGE_H - 2 * _MARGIN - 50) / _LINE)
    pages = [rows[i : i + per_page] for i in range(0, len(rows), per_page)] or [[]]
    stamp = datetime.now(UTC).strftime("%d/%m/%Y %H:%M UTC")

    streams = []
    for n, page in enumerate(pages, start=1):
        ops = ["BT", f"/F2 14 Tf {_MARGIN} {_PAGE_H - _MARGIN} Td ({_pdf_text(title)}) Tj", "ET"]
        info = f"New Here - {stamp} - {len(rows)} ligne(s) - page {n}/{len(pages)}"
        ops += [
            "BT",
            f"/F1 8 Tf {_MARGIN} {_PAGE_H - _MARGIN - 16} Td ({_pdf_text(info)}) Tj",
            "ET",
        ]
        y = _PAGE_H - _MARGIN - 40
        for i, h in enumerate(head):
            x = _MARGIN + i * col_w
            ops += ["BT", f"/F2 {_FONT} Tf {x:.1f} {y} Td ({_pdf_text(_fit(h, col_w))}) Tj", "ET"]
        ops.append(f"{_MARGIN} {y - 4} m {_PAGE_W - _MARGIN} {y - 4} l 0.5 w S")
        for row in page:
            y -= _LINE
            for i, cell in enumerate(row):
                x = _MARGIN + i * col_w
                text = _pdf_text(_fit(str(cell if cell is not None else ""), col_w))
                ops += ["BT", f"/F1 {_FONT} Tf {x:.1f} {y} Td ({text}) Tj", "ET"]
        streams.append("\n".join(ops).encode("latin-1"))

    objects: list[bytes] = []
    n_pages = len(streams)
    # 1 catalog, 2 pages, 3 F1, 4 F2, then (page, content) pairs.
    kids = " ".join(f"{5 + 2 * i} 0 R" for i in range(n_pages))
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {n_pages} >>".encode())
    for base in ("Helvetica", "Helvetica-Bold"):
        objects.append(
            f"<< /Type /Font /Subtype /Type1 /BaseFont /{base} "
            f"/Encoding /WinAnsiEncoding >>".encode()
        )
    for i, stream in enumerate(streams):
        content_ref = 6 + 2 * i
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {_PAGE_W} {_PAGE_H}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
            f"/Contents {content_ref} 0 R >>".encode()
        )
        objects.append(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    )
    return bytes(out)


# ---- entry points ----------------------------------------------------------------------------


def export(
    db: Session,
    user: CurrentUser,
    dataset: str,
    fmt: str,
    *,
    partner_id: uuid.UUID | None = None,
    event_id: uuid.UUID | None = None,
) -> tuple[bytes, str, str]:
    """Returns (body, media type, filename). `partner_id` set → a partner export (their data
    only, membership checked); unset → an admin export (admin role, their cities)."""
    if fmt not in FORMATS:
        raise problem("invalid_export", "Format: csv or pdf.")
    if partner_id is not None:
        from app.services.partner import get_managed_partner

        get_managed_partner(db, user, partner_id)
        if dataset not in PARTNER_DATASETS:
            raise problem("invalid_export", "Unknown dataset.")
        city_ids = None
    else:
        if not user.has_role("admin", "super_admin"):
            raise problem("forbidden")
        if dataset not in ADMIN_DATASETS + ("redemptions",):
            raise problem("invalid_export", "Unknown dataset.")
        city_ids = None if user.can_access_all_cities else list(user.allowed_city_ids)

    head, rows = _BUILDERS[dataset](db, city_ids, partner_id=partner_id, event_id=event_id)
    title = TITLES[dataset]
    if partner_id is not None:
        partner = db.get(Partner, partner_id)
        title = f"{title} — {partner.name}" if partner else title

    from app.services.audit import record_audit

    record_audit(
        db,
        admin_user_id=user.id,
        action="data_exported",
        entity_type="export",
        meta={
            "dataset": dataset,
            "format": fmt,
            "partner_id": str(partner_id or ""),
            "rows": len(rows),
        },
    )
    day = datetime.now(UTC).strftime("%Y-%m-%d")
    name = f"newhere-{dataset}-{day}.{fmt}"
    if fmt == "csv":
        return to_csv(head, rows), "text/csv; charset=utf-8", name
    return to_pdf(title, head, rows), "application/pdf", name
