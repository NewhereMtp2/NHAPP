"""Payment provider port + stub + real Stripe adapter (ADR-008/025/058).

The seam carries a typed `CheckoutIntent` (everything Stripe Checkout needs). The stub returns a
fake Checkout URL/coupon id and charges nothing; the dev webhook simulator (/dev/stripe/complete)
stands in for Stripe events in stub mode. The real adapter creates hosted Checkout Sessions
(static Price for subscriptions, dynamic `price_data` for tickets), mirrors promo coupons, and
applies VAT via manual Stripe Tax Rates (inclusive/TTC) — never Stripe Tax (ADR-058).

`import stripe` is lazy (inside methods) so stub/tests never need the SDK configured.
"""

from __future__ import annotations

import contextlib
import secrets
from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings
from app.core.errors import problem


@dataclass
class CheckoutSession:
    session_id: str
    url: str


@dataclass
class CheckoutIntent:
    mode: str  # 'subscription' | 'payment'
    reference: str  # our subscription/order id → Stripe client_reference_id
    success_url: str
    cancel_url: str
    price_id: str | None = None  # subscription: a static Stripe Price id
    amount_cents: int | None = None  # ticket: dynamic price_data unit_amount
    currency: str | None = None
    product_name: str | None = None
    customer_email: str | None = None
    stripe_coupon_id: str | None = None  # mirrored promo coupon (ADR-025)
    tax_rate_id: str | None = None  # manual VAT TaxRate id (ADR-058)
    metadata: dict[str, str] | None = None  # Stripe session metadata (event/occurrence/order ids)
    # Lot D2 (ADR-106): a partner sale is a destination charge — paid on New Here's account, the
    # partner (connected account, settlement merchant) receives it minus New Here's commission
    # (the application fee). None = a plain New Here sale.
    connected_account_id: str | None = None
    application_fee_cents: int | None = None


@dataclass
class ConnectedAccount:
    """What we mirror of a partner's Stripe Express account (ADR-105)."""

    account_id: str
    charges_enabled: bool
    payouts_enabled: bool
    details_submitted: bool
    disabled_reason: str | None = None


@dataclass
class ChargeFees:
    """What Stripe reports on a paid sale once it is settled (ADR-110)."""

    stripe_fee_cents: int | None  # None = not known yet (retry later)
    application_fee_id: str | None


@dataclass
class BillingIdentity:
    """A partner as New Here's invoicing customer (ADR-109)."""

    name: str
    email: str | None
    address_line1: str
    postal_code: str
    city: str
    country: str
    siren: str
    vat_number: str | None
    partner_id: str


@dataclass
class IssuedDocument:
    """An invoice or credit note Stripe issued (ADR-109)."""

    stripe_id: str
    number: str | None
    pdf_url: str | None
    total_cents: int


@dataclass
class PriceSpec:
    lookup_key: str  # stable key → idempotent find-or-create
    unit_amount: int  # TTC (VAT inclusive via a manual Tax Rate at checkout, ADR-058)
    currency: str
    interval: str  # 'month'
    interval_count: int  # 1 (monthly) | 6 (semiannual)


class PaymentProvider(Protocol):
    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        """Create a Checkout Session for a subscription or a ticket order."""
        ...

    def ensure_prices(self, *, product_name: str, specs: list[PriceSpec]) -> dict[str, str]:
        """Idempotently ensure the recurring Prices exist (matched by lookup_key) under one
        Product; return {lookup_key: price_id}. Safe to re-run (ADR-066)."""
        ...

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        """Mirror a NewHere promo as a Stripe coupon; returns the coupon id."""
        ...

    def delete_coupon(self, coupon_id: str) -> None: ...

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        """Cancel a Stripe subscription; at_period_end keeps access until the paid period ends."""
        ...

    def resume_subscription(self, stripe_subscription_id: str) -> None:
        """Undo a pending cancel-at-period-end so the subscription renews again (ADR-081)."""
        ...

    def refund_payment(
        self,
        payment_intent_id: str,
        *,
        amount_cents: int | None = None,
        connected_account_id: str | None = None,
        refund_application_fee: bool = True,
    ) -> str:
        """Refund a ticket payment; returns the refund id. `amount_cents` is None for a full
        refund (ADR-088). A partner sale (destination charge) also reverses the partner's
        transfer; New Here's fee is returned pro rata unless `refund_application_fee` is False
        (a refund the partner caused: New Here keeps its fee, ADR-107)."""
        ...

    def create_connected_account(self, *, email: str | None, partner_id: str) -> str:
        """Create a Stripe Express account for a partner (France); returns its id (ADR-105)."""
        ...

    def create_account_link(self, account_id: str, *, refresh_url: str, return_url: str) -> str:
        """A one-time Stripe-hosted onboarding link for that account."""
        ...

    def retrieve_account(self, account_id: str) -> ConnectedAccount: ...

    def available_balance(self, account_id: str, currency: str) -> int:
        """Cents a connected account can pay out now (ADR-108)."""
        ...

    def ensure_customer(self, customer_id: str | None, billing: BillingIdentity) -> str:
        """Create or update the partner's Stripe Customer on New Here's account (ADR-109)."""
        ...

    def charge_fees(self, payment_intent_id: str, *, amount_cents: int) -> ChargeFees:
        """The actual Stripe fee of a paid sale and its application fee id (ADR-110)."""
        ...

    def refund_application_fee(
        self, application_fee_id: str, *, amount_cents: int, idempotency_key: str
    ) -> None:
        """Give part of New Here's application fee back to the partner (ADR-110)."""
        ...

    def ensure_commission_tax_rate(self, vat_pct: float) -> str:
        """The (exclusive) VAT Tax Rate put on commission invoices; found or created once."""
        ...

    def issue_invoice(
        self,
        customer_id: str,
        *,
        lines: list[tuple[str, int]],
        currency: str,
        tax_rate_id: str,
        memo: str,
        metadata: dict[str, str],
        idempotency_key: str,
    ) -> IssuedDocument:
        """Issue a finalized invoice (lines HT + VAT) already settled out of band: New Here kept
        its fees on each sale (ADR-109)."""
        ...

    def issue_credit_note(
        self,
        invoice_id: str,
        *,
        lines: list[tuple[str, int]],
        tax_rate_id: str,
        memo: str,
        idempotency_key: str,
    ) -> IssuedDocument:
        """Credit part of an invoice (fees given back after refunds), settled out of band."""
        ...

    def create_payout(
        self,
        account_id: str,
        *,
        amount_cents: int,
        currency: str,
        idempotency_key: str,
        metadata: dict[str, str],
    ) -> str:
        """Pay a partner's balance out to its bank account; returns the payout id (ADR-108).
        The idempotency key makes a retried run never pay twice."""
        ...


class StubPaymentProvider:
    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        session_id = f"cs_stub_{secrets.token_hex(8)}"
        return CheckoutSession(
            session_id=session_id,
            url=f"https://stub.checkout.local/{intent.mode}/{intent.reference}?session={session_id}",
        )

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        return f"co_stub_{secrets.token_hex(6)}"

    def delete_coupon(self, coupon_id: str) -> None:
        return None

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        return None

    def resume_subscription(self, stripe_subscription_id: str) -> None:
        return None

    def refund_payment(
        self,
        payment_intent_id: str,
        *,
        amount_cents: int | None = None,
        connected_account_id: str | None = None,
        refund_application_fee: bool = True,
    ) -> str:
        return f"re_stub_{secrets.token_hex(6)}"

    def create_connected_account(self, *, email: str | None, partner_id: str) -> str:
        return f"acct_stub_{secrets.token_hex(6)}"

    def create_account_link(self, account_id: str, *, refresh_url: str, return_url: str) -> str:
        # No Stripe form in stub mode: straight back to the app, as if onboarding succeeded.
        return return_url

    def retrieve_account(self, account_id: str) -> ConnectedAccount:
        return ConnectedAccount(account_id, True, True, True, None)

    def available_balance(self, account_id: str, currency: str) -> int:
        return 10**9  # stub: always enough

    def ensure_customer(self, customer_id: str | None, billing: BillingIdentity) -> str:
        return customer_id or f"cus_stub_{secrets.token_hex(6)}"

    def ensure_commission_tax_rate(self, vat_pct: float) -> str:
        return "txr_stub_commission"

    def charge_fees(self, payment_intent_id: str, *, amount_cents: int) -> ChargeFees:
        # Stub: the EEA standard card rate.
        return ChargeFees(round(amount_cents * 0.015) + 25, f"fee_stub_{payment_intent_id}")

    def refund_application_fee(
        self, application_fee_id: str, *, amount_cents: int, idempotency_key: str
    ) -> None:
        return None

    def issue_invoice(
        self,
        customer_id: str,
        *,
        lines: list[tuple[str, int]],
        currency: str,
        tax_rate_id: str,
        memo: str,
        metadata: dict[str, str],
        idempotency_key: str,
    ) -> IssuedDocument:
        ht = sum(a for _, a in lines)
        vat_pct = get_settings().commission_vat_pct
        return IssuedDocument(
            f"in_stub_{secrets.token_hex(6)}",
            f"STUB-{secrets.token_hex(3).upper()}",
            None,
            ht + round(ht * vat_pct / 100),
        )

    def issue_credit_note(
        self,
        invoice_id: str,
        *,
        lines: list[tuple[str, int]],
        tax_rate_id: str,
        memo: str,
        idempotency_key: str,
    ) -> IssuedDocument:
        ht = sum(a for _, a in lines)
        vat_pct = get_settings().commission_vat_pct
        return IssuedDocument(
            f"cn_stub_{secrets.token_hex(6)}",
            f"STUB-CN-{secrets.token_hex(3).upper()}",
            None,
            ht + round(ht * vat_pct / 100),
        )

    def create_payout(
        self,
        account_id: str,
        *,
        amount_cents: int,
        currency: str,
        idempotency_key: str,
        metadata: dict[str, str],
    ) -> str:
        return f"po_stub_{secrets.token_hex(6)}"

    def ensure_prices(self, *, product_name: str, specs: list[PriceSpec]) -> dict[str, str]:
        # Deterministic fake ids so stub-mode dev/tests are offline and idempotent.
        return {spec.lookup_key: f"price_stub_{spec.lookup_key}" for spec in specs}


class StripePaymentProvider:
    """Real Stripe Checkout (hosted). VAT via manual Tax Rates (inclusive/TTC), ADR-058."""

    def _stripe(self):  # type: ignore[no-untyped-def]
        import stripe

        stripe.api_key = get_settings().stripe_secret_key
        return stripe

    def create_checkout_session(self, intent: CheckoutIntent) -> CheckoutSession:
        stripe = self._stripe()
        tax_rates = [intent.tax_rate_id] if intent.tax_rate_id else None

        if intent.mode == "subscription":
            line_item: dict = {"price": intent.price_id, "quantity": 1}
        else:
            line_item = {
                "price_data": {
                    "currency": intent.currency or "eur",
                    "unit_amount": intent.amount_cents,
                    "product_data": {"name": intent.product_name or "NewHere"},
                },
                "quantity": 1,
            }
        connected = intent.connected_account_id
        if tax_rates:
            line_item["tax_rates"] = tax_rates

        params: dict = {
            "mode": intent.mode,
            "line_items": [line_item],
            "client_reference_id": intent.reference,
            "success_url": intent.success_url,
            "cancel_url": intent.cancel_url,
            # Checkout Studio settings (hosted page kept, ADR-058). Tax stays manual Tax Rates.
            "billing_address_collection": "auto",
            "phone_number_collection": {"enabled": False},
            "automatic_tax": {"enabled": False},
        }
        if intent.mode == "subscription":
            params["payment_method_collection"] = "always"
        else:
            params["submit_type"] = "auto"
        if intent.customer_email:
            params["customer_email"] = intent.customer_email
        if intent.stripe_coupon_id:
            params["discounts"] = [{"coupon": intent.stripe_coupon_id}]
        payment_intent_data: dict = {}
        if intent.metadata:
            # Identify what was bought from the Stripe dashboard/webhooks (event.md). Also stamp
            # the PaymentIntent so refunds/disputes carry it.
            params["metadata"] = intent.metadata
            payment_intent_data["metadata"] = intent.metadata
        if connected:
            # Destination charge (ADR-106): the partner is the merchant of record (on_behalf_of)
            # and receives the payment minus New Here's commission (application fee).
            payment_intent_data["on_behalf_of"] = connected
            payment_intent_data["transfer_data"] = {"destination": connected}
            if intent.application_fee_cents:
                payment_intent_data["application_fee_amount"] = intent.application_fee_cents
        if payment_intent_data:
            params["payment_intent_data"] = payment_intent_data

        try:
            session = stripe.checkout.Session.create(**params)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return CheckoutSession(session_id=session.id, url=session.url)

    def create_coupon(
        self,
        *,
        name: str,
        percent_off: int | None = None,
        amount_off_cents: int | None = None,
        currency: str | None = None,
        max_redemptions: int | None = None,
    ) -> str:
        stripe = self._stripe()
        params: dict = {"name": name, "duration": "once"}
        if percent_off is not None:
            params["percent_off"] = percent_off
        else:
            params["amount_off"] = amount_off_cents
            params["currency"] = currency or "eur"
        if max_redemptions is not None:
            params["max_redemptions"] = max_redemptions
        try:
            coupon = stripe.Coupon.create(**params)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return coupon.id

    def delete_coupon(self, coupon_id: str) -> None:
        stripe = self._stripe()
        with contextlib.suppress(stripe.StripeError):  # best-effort
            stripe.Coupon.delete(coupon_id)

    def cancel_subscription(
        self, stripe_subscription_id: str, *, at_period_end: bool = True
    ) -> None:
        # cancel_at_period_end=True keeps the sub active until current_period_end, then Stripe
        # fires customer.subscription.deleted (handled by the webhook). No refund (ADR-059).
        stripe = self._stripe()
        try:
            stripe.Subscription.modify(stripe_subscription_id, cancel_at_period_end=at_period_end)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc

    def resume_subscription(self, stripe_subscription_id: str) -> None:
        # Clearing cancel_at_period_end resumes renewals; only valid while the period runs.
        stripe = self._stripe()
        try:
            stripe.Subscription.modify(stripe_subscription_id, cancel_at_period_end=False)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc

    def refund_payment(
        self,
        payment_intent_id: str,
        *,
        amount_cents: int | None = None,
        connected_account_id: str | None = None,
        refund_application_fee: bool = True,
    ) -> str:
        # Refunds go against the PaymentIntent, not the Checkout Session: the session is a
        # front-door and stops existing as a handle once paid (ADR-088).
        stripe = self._stripe()
        params: dict = {"payment_intent": payment_intent_id}
        if amount_cents is not None:
            params["amount"] = amount_cents
        if connected_account_id:
            # Destination charge (ADR-106): take the money back from the partner (reverse the
            # transfer). New Here's fee goes back too, unless the partner caused the refund
            # (ADR-107): then New Here keeps it and the partner bears commission and fees.
            params["reverse_transfer"] = True
            params["refund_application_fee"] = refund_application_fee
        try:
            refund = stripe.Refund.create(**params)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return str(refund.id)

    def create_connected_account(self, *, email: str | None, partner_id: str) -> str:
        stripe = self._stripe()
        try:
            account = stripe.Account.create(
                type="express",
                country="FR",
                **({"email": email} if email else {}),
                capabilities={
                    "card_payments": {"requested": True},
                    "transfers": {"requested": True},
                },
                # Funds stay on the partner's balance until NewHere releases them, 7 days after
                # the event (ADR-104): manual payouts.
                settings={"payouts": {"schedule": {"interval": "manual"}}},
                metadata={"newhere_partner_id": partner_id},
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return str(account.id)

    def create_account_link(self, account_id: str, *, refresh_url: str, return_url: str) -> str:
        stripe = self._stripe()
        try:
            link = stripe.AccountLink.create(
                account=account_id,
                refresh_url=refresh_url,
                return_url=return_url,
                type="account_onboarding",
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return str(link.url)

    def retrieve_account(self, account_id: str) -> ConnectedAccount:
        stripe = self._stripe()
        try:
            a = stripe.Account.retrieve(account_id)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return account_from_stripe(a)

    def available_balance(self, account_id: str, currency: str) -> int:
        stripe = self._stripe()
        try:
            balance = stripe.Balance.retrieve(stripe_account=account_id)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return sum(int(b["amount"]) for b in balance["available"] if b["currency"] == currency)

    def charge_fees(self, payment_intent_id: str, *, amount_cents: int) -> ChargeFees:
        stripe = self._stripe()
        try:
            pi = stripe.PaymentIntent.retrieve(
                payment_intent_id, expand=["latest_charge.balance_transaction"]
            ).to_dict()
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        charge = pi.get("latest_charge") or {}
        bt = charge.get("balance_transaction") if isinstance(charge, dict) else None
        fee_id = charge.get("application_fee") if isinstance(charge, dict) else None
        if isinstance(fee_id, dict):
            fee_id = fee_id.get("id")
        if not isinstance(bt, dict):
            return ChargeFees(None, fee_id)
        stripe_fee = sum(
            int(d["amount"]) for d in bt.get("fee_details") or [] if d.get("type") == "stripe_fee"
        )
        return ChargeFees(stripe_fee, fee_id)

    def refund_application_fee(
        self, application_fee_id: str, *, amount_cents: int, idempotency_key: str
    ) -> None:
        stripe = self._stripe()
        try:
            stripe.ApplicationFee.create_refund(
                application_fee_id, amount=amount_cents, idempotency_key=idempotency_key
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc

    def ensure_customer(self, customer_id: str | None, billing: BillingIdentity) -> str:
        stripe = self._stripe()
        params: dict = {
            "name": billing.name,
            "address": {
                "line1": billing.address_line1,
                "postal_code": billing.postal_code,
                "city": billing.city,
                "country": billing.country,
            },
            "preferred_locales": ["fr"],
            "metadata": {"newhere_partner_id": billing.partner_id},
            # Mandatory B2B mention: the customer's SIREN (ADR-109).
            "invoice_settings": {"custom_fields": [{"name": "SIREN", "value": billing.siren}]},
        }
        if billing.email:
            params["email"] = billing.email
        try:
            if customer_id:
                stripe.Customer.modify(customer_id, **params)
            else:
                customer_id = str(stripe.Customer.create(**params).id)
            if billing.vat_number:
                existing = stripe.Customer.list_tax_ids(customer_id, limit=10)
                if not any(t["value"] == billing.vat_number for t in existing["data"]):
                    for t in existing["data"]:
                        stripe.Customer.delete_tax_id(customer_id, t["id"])
                    stripe.Customer.create_tax_id(
                        customer_id, type="eu_vat", value=billing.vat_number
                    )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return customer_id

    def ensure_commission_tax_rate(self, vat_pct: float) -> str:
        stripe = self._stripe()
        marker = f"commission_vat_{vat_pct:g}"
        try:
            for rate in stripe.TaxRate.list(active=True, limit=100).auto_paging_iter():
                meta = rate.to_dict().get("metadata") or {}
                if meta.get("newhere") == marker:
                    return str(rate.id)
            return str(
                stripe.TaxRate.create(
                    display_name="TVA",
                    percentage=vat_pct,
                    inclusive=False,
                    country="FR",
                    jurisdiction="FR",
                    description=f"TVA {vat_pct:g} % sur commission New Here",
                    metadata={"newhere": marker},
                ).id
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc

    def issue_invoice(
        self,
        customer_id: str,
        *,
        lines: list[tuple[str, int]],
        currency: str,
        tax_rate_id: str,
        memo: str,
        metadata: dict[str, str],
        idempotency_key: str,
    ) -> IssuedDocument:
        stripe = self._stripe()
        try:
            invoice = stripe.Invoice.create(
                customer=customer_id,
                currency=currency,
                # Settled out of band right after finalizing; auto_advance off so Stripe never
                # tries to collect it (no partner email needed either).
                collection_method="charge_automatically",
                auto_advance=False,
                pending_invoice_items_behavior="exclude",
                description=memo,
                metadata=metadata,
                idempotency_key=f"{idempotency_key}-invoice",
            )
            for i, (description, amount) in enumerate(lines):
                stripe.InvoiceItem.create(
                    customer=customer_id,
                    invoice=invoice.id,
                    currency=currency,
                    amount=amount,
                    description=description,
                    tax_rates=[tax_rate_id],
                    idempotency_key=f"{idempotency_key}-line-{i}",
                )
            stripe.Invoice.finalize_invoice(invoice.id, auto_advance=False)
            # Already settled: New Here kept its fee on each sale (application fees).
            paid = stripe.Invoice.pay(invoice.id, paid_out_of_band=True)
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return IssuedDocument(
            str(paid.id),
            getattr(paid, "number", None),
            getattr(paid, "invoice_pdf", None),
            int(paid["total"]),
        )

    def issue_credit_note(
        self,
        invoice_id: str,
        *,
        lines: list[tuple[str, int]],
        tax_rate_id: str,
        memo: str,
        idempotency_key: str,
    ) -> IssuedDocument:
        stripe = self._stripe()
        cn_lines = [
            {
                "type": "custom_line_item",
                "description": description,
                "quantity": 1,
                "unit_amount": amount,
                "tax_rates": [tax_rate_id],
            }
            for description, amount in lines
        ]
        try:
            preview = stripe.CreditNote.preview(invoice=invoice_id, lines=cn_lines)
            note = stripe.CreditNote.create(
                invoice=invoice_id,
                lines=cn_lines,
                memo=memo,
                # Given back on the sale itself (refund_application_fee), not through Stripe.
                out_of_band_amount=preview["total"],
                idempotency_key=idempotency_key,
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return IssuedDocument(
            str(note.id),
            getattr(note, "number", None),
            getattr(note, "pdf", None),
            int(note["total"]),
        )

    def create_payout(
        self,
        account_id: str,
        *,
        amount_cents: int,
        currency: str,
        idempotency_key: str,
        metadata: dict[str, str],
    ) -> str:
        # Express accounts are on manual payouts (ADR-105): New Here releases the funds.
        stripe = self._stripe()
        try:
            payout = stripe.Payout.create(
                amount=amount_cents,
                currency=currency,
                metadata=metadata,
                stripe_account=account_id,
                idempotency_key=idempotency_key,
            )
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return str(payout.id)

    def ensure_prices(self, *, product_name: str, specs: list[PriceSpec]) -> dict[str, str]:
        # Idempotent: a Price is matched by its lookup_key; the shared Product is found by a
        # metadata marker, else created. Only re-creates Prices that don't already exist (ADR-066).
        stripe = self._stripe()
        out: dict[str, str] = {}
        product_id: str | None = None
        try:
            for spec in specs:
                found = stripe.Price.list(lookup_keys=[spec.lookup_key], active=True, limit=1)
                if found.data:
                    out[spec.lookup_key] = found.data[0].id
                    continue
                if product_id is None:
                    product_id = self._ensure_product(stripe, product_name)
                price = stripe.Price.create(
                    product=product_id,
                    unit_amount=spec.unit_amount,
                    currency=spec.currency,
                    recurring={"interval": spec.interval, "interval_count": spec.interval_count},
                    lookup_key=spec.lookup_key,
                )
                out[spec.lookup_key] = price.id
        except stripe.StripeError as exc:  # pragma: no cover - exercised via mock
            raise problem("payment_provider_error", str(exc)) from exc
        return out

    def _ensure_product(self, stripe, product_name: str) -> str:  # type: ignore[no-untyped-def]
        marker = "metadata['newhere_product']:'subscription'"
        with contextlib.suppress(stripe.StripeError):  # Search may lag; fall back to create
            found = stripe.Product.search(query=marker, limit=1)
            if found.data:
                return found.data[0].id
        product = stripe.Product.create(
            name=product_name, metadata={"newhere_product": "subscription"}
        )
        return product.id


def account_from_stripe(a) -> ConnectedAccount:  # type: ignore[no-untyped-def]
    """Map a Stripe Account (object or webhook dict) to what we mirror."""
    get = a.get if hasattr(a, "get") else lambda k, d=None: getattr(a, k, d)
    req = get("requirements") or {}
    reason = req.get("disabled_reason") if hasattr(req, "get") else None
    return ConnectedAccount(
        account_id=str(get("id")),
        charges_enabled=bool(get("charges_enabled")),
        payouts_enabled=bool(get("payouts_enabled")),
        details_submitted=bool(get("details_submitted")),
        disabled_reason=reason,
    )


def get_payment_provider() -> PaymentProvider:
    if get_settings().payment_is_real:
        return StripePaymentProvider()
    return StubPaymentProvider()
