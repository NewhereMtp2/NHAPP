"""User stories — monthly commission invoices issued by Stripe (ADR-109).

Exercised offline by mocking the Stripe SDK (PAYMENT_MODE=real): on the 1st, each partner gets
one Stripe invoice for the fees New Here kept on last month's sales (commission + payment fee,
HT, + 20 % VAT), already settled; a partner with incomplete billing details is skipped; a sale
refunded after being invoiced, with New Here's fee given back, gets a credit note.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
import stripe

import app.core.config as config
from app.db.seed import seed_categories
from app.models.organization import Partner
from app.models.payment import EventOrder, PartnerInvoice

pytestmark = pytest.mark.story

INTERNAL = "test-internal-key"
NOW = datetime.now(UTC)
LAST_MONTH = (NOW.replace(day=1) - timedelta(days=10)).replace(hour=12)


class _Obj(dict):
    """A dict with attribute access, like the Stripe SDK's objects."""

    __getattr__ = dict.get


@pytest.fixture
def world(db, client, make_city, make_user, grant_role, auth_headers, monkeypatch, signup):
    monkeypatch.setenv("PAYMENT_MODE", "real")
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("INTERNAL_API_KEY", INTERNAL)
    config.get_settings.cache_clear()
    seed_categories(db)
    city = make_city()
    admin = make_user(f"inv-admin-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    ah = auth_headers(admin)
    pid = client.post(
        "/admin/partners", headers=ah, json={"name": "Café Facture", "city_id": str(city.id)}
    ).json()["id"]
    token = client.post(f"/admin/partners/{pid}/invite", headers=ah, json={}).json()["token"]
    owner = signup(f"inv-owner-{uuid.uuid4().hex[:6]}@exemple.fr")
    owner.post("/partner/invitations/accept", {"token": token})
    partner = db.get(Partner, uuid.UUID(pid))
    partner.stripe_account_id = f"acct_{uuid.uuid4().hex[:12]}"
    partner.stripe_charges_enabled = True
    db.flush()
    buyer = make_user(f"inv-buyer-{uuid.uuid4().hex[:6]}@newhere.io", city_id=city.id)
    monkeypatch.setattr(
        stripe.checkout.Session,
        "create",
        lambda **kw: SimpleNamespace(id="cs_inv", url="https://checkout.stripe.com/pay/cs_inv"),
    )
    yield {"city": city, "ah": ah, "partner": partner, "owner": owner, "bh": auth_headers(buyer)}
    config.get_settings.cache_clear()


def _sale(client, db, w, *, paid_at: datetime = LAST_MONTH) -> EventOrder:
    detail = client.post(
        "/events",
        headers=w["ah"],
        json={
            "title": f"Atelier {uuid.uuid4().hex[:4]}",
            "city_id": str(w["city"].id),
            "partner_id": str(w["partner"].id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (NOW + timedelta(days=5)).isoformat(),
            "status": "published",
            "is_free": False,
            "price_cents": 2000,
            "currency": "eur",
        },
    ).json()
    occ = detail["occurrences"][0]["id"]
    checkout = client.post(f"/occurrences/{occ}/checkout", headers=w["bh"], json={}).json()
    order = db.get(EventOrder, uuid.UUID(checkout["order_id"]))
    order.status = "paid"
    order.paid_at = paid_at
    db.flush()
    return order


def _mock_invoicing(monkeypatch) -> dict[str, list]:
    calls: dict[str, list] = {"customer": [], "item": [], "invoice": [], "credit_note": []}
    monkeypatch.setattr(
        stripe.TaxRate, "list", lambda **kw: SimpleNamespace(auto_paging_iter=lambda: iter([]))
    )
    monkeypatch.setattr(stripe.TaxRate, "create", lambda **kw: _Obj(id="txr_20"))

    def customer(**kw):
        calls["customer"].append(kw)
        return _Obj(id="cus_1")

    monkeypatch.setattr(stripe.Customer, "create", customer)
    monkeypatch.setattr(stripe.Customer, "list_tax_ids", lambda cid, **kw: {"data": []})
    monkeypatch.setattr(stripe.Customer, "create_tax_id", lambda cid, **kw: _Obj(id="txi_1"))

    def invoice(**kw):
        calls["invoice"].append(kw)
        return _Obj(id=f"in_{len(calls['invoice'])}")

    monkeypatch.setattr(stripe.Invoice, "create", invoice)
    monkeypatch.setattr(
        stripe.InvoiceItem, "create", lambda **kw: calls["item"].append(kw) or _Obj(id="ii")
    )
    monkeypatch.setattr(stripe.Invoice, "finalize_invoice", lambda iid, **kw: _Obj(id=iid))

    def pay(iid, **kw):
        assert kw == {"paid_out_of_band": True}
        ht = sum(i["amount"] for i in calls["item"])
        return _Obj(
            id=iid,
            number="NH-0001",
            invoice_pdf="https://pay.stripe.com/inv.pdf",
            total=ht + round(ht * 0.2),
        )

    monkeypatch.setattr(stripe.Invoice, "pay", pay)
    monkeypatch.setattr(
        stripe.CreditNote,
        "preview",
        lambda **kw: {"total": sum(line["unit_amount"] for line in kw["lines"]) * 12 // 10},
    )

    def credit(**kw):
        calls["credit_note"].append(kw)
        return _Obj(
            id="cn_1",
            number="NH-0001-CN-01",
            pdf="https://pay.stripe.com/cn.pdf",
            total=kw["out_of_band_amount"],
        )

    monkeypatch.setattr(stripe.CreditNote, "create", credit)
    return calls


def _run(client) -> dict:
    r = client.post("/internal/commission-invoices/run", headers={"X-Internal-Key": INTERNAL})
    assert r.status_code == 200, r.text
    return r.json()


def _fill_billing(w) -> None:
    r = w["owner"].patch(
        f"/partner/profile/{w['partner'].id}",
        {
            "billing_name": "Café Facture SARL",
            "billing_address_line1": "1 place de la Comédie",
            "billing_postal_code": "34000",
            "billing_city": "Montpellier",
            "billing_country": "fr",
            "siren": "123.456-789",
            "vat_number": "fr 12 123456789",
            "vat_regime": "assujetti",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["profile_updated_at"]  # shown as « Enregistré le … »


def test_story_partner_receives_monthly_commission_invoice(world, client, db, monkeypatch):
    """En tant que partenaire, je reçois chaque mois une facture Stripe de New Here pour la
    commission et les frais prélevés sur mes ventes du mois précédent (HT + TVA 20 %), déjà
    réglée ; tant que mes informations de facturation manquent, elle attend."""
    a = _sale(client, db, world)
    b = _sale(client, db, world)
    this_month = _sale(client, db, world, paid_at=NOW)
    calls = _mock_invoicing(monkeypatch)

    # Billing details missing → skipped, listed for New Here; the partner sees what's missing.
    recap = _run(client)
    assert recap["invoices"] == [] and "siren" in recap["skipped"][0]["missing"]
    status = world["owner"].get(f"/partner/payments/{world['partner'].id}").json()
    assert "siren" in status["billing_missing"]

    # An invalid SIREN is refused.
    bad = world["owner"].patch(f"/partner/profile/{world['partner'].id}", {"siren": "12"})
    assert bad.status_code == 422 and bad.json()["code"] == "invalid_siren"

    _fill_billing(world)
    assert (
        world["owner"].get(f"/partner/payments/{world['partner'].id}").json()["billing_missing"]
        == []
    )
    recap = _run(client)
    assert len(recap["invoices"]) == 1

    # The partner's Stripe customer carries the mandatory mentions.
    assert calls["customer"][0]["name"] == "Café Facture SARL"
    assert calls["customer"][0]["invoice_settings"]["custom_fields"][0]["value"] == "123456789"
    # Two HT lines (commission, payment fee) with 20 % VAT; only last month's sales.
    items = calls["item"]
    assert [i["tax_rates"] for i in items] == [["txr_20"], ["txr_20"]]
    assert items[0]["amount"] == a.commission_cents + b.commission_cents
    assert items[1]["amount"] == a.payment_fee_cents + b.payment_fee_cents
    invoice = db.scalars(
        __import__("sqlalchemy")
        .select(PartnerInvoice)
        .where(PartnerInvoice.partner_id == world["partner"].id)
    ).one()
    assert invoice.total_cents == a.application_fee_cents + b.application_fee_cents
    for o in (a, b, this_month):
        db.refresh(o)
    assert a.commission_invoice_id == invoice.id and this_month.commission_invoice_id is None

    # Re-running invoices nothing twice.
    assert _run(client)["invoices"] == []

    # The partner lists its invoice with the Stripe PDF.
    listed = world["owner"].get(f"/partner/payments/{world['partner'].id}/invoices").json()
    assert listed[0]["number"] == "NH-0001" and listed[0]["pdf_url"].endswith(".pdf")


def test_story_refund_after_invoicing_gets_a_credit_note(world, client, db, monkeypatch):
    """En tant que partenaire, si une vente déjà facturée est remboursée et que New Here rend sa
    commission, je reçois un avoir ; si c'est moi qui ai causé le remboursement, pas d'avoir."""
    _fill_billing(world)
    returned = _sale(client, db, world)
    kept = _sale(client, db, world)
    calls = _mock_invoicing(monkeypatch)
    _run(client)

    returned.status, returned.application_fee_kept = "refunded", False
    kept.status, kept.application_fee_kept = "refunded", True
    db.flush()
    recap = _run(client)
    assert len(recap["credit_notes"]) == 1 and len(calls["credit_note"]) == 1
    note = calls["credit_note"][0]
    assert sum(line["unit_amount"] for line in note["lines"]) == (
        returned.commission_cents + returned.payment_fee_cents
    )
    db.refresh(returned)
    db.refresh(kept)
    assert returned.commission_credit_note_id and kept.commission_credit_note_id is None
    assert _run(client)["credit_notes"] == []  # never twice
