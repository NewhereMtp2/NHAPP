"""Central error-code catalog (ADR-045).

The Problem Details `code` (ADR-035) is the stable machine-readable contract. This module is the
single source of truth: each code maps to its HTTP status, title and a default detail. Use
`problem(code, detail?)` to raise — it builds the `ProblemException` rendered by the handlers in
`app/core/problem.py`. Keep codes specific (one situation = one code); the frontend maps codes to
user-facing messages (`frontend/src/lib/errors.ts`).
"""

from __future__ import annotations

from app.core.problem import ProblemException

# code -> (http_status, title, default_detail)
ERROR_CATALOG: dict[str, tuple[int, str, str]] = {
    # 401 — authentication
    "unauthorized": (401, "Unauthorized", "Authentication is required."),
    "invalid_token": (401, "Unauthorized", "Invalid or expired token."),
    "invalid_match_token": (401, "Unauthorized", "Invalid or expired match link."),
    # A closed or suspended account gets told which it is: "unknown account" on a login that
    # worked yesterday reads as a bug, and support can't triage it (ADR-079). Still 401, not
    # 403 — the session has to be dropped and the person sent back to login; only the `code`
    # differs, so the login screen can say what actually happened.
    "account_suspended": (401, "Unauthorized", "This account has been suspended."),
    "account_closed": (401, "Unauthorized", "This account has been closed."),
    # 400 — bad request
    "invalid_webhook_signature": (400, "Bad Request", "Invalid webhook signature."),
    # 402 — subscription gate (ADR-016)
    "subscription_required": (402, "Payment Required", "An active subscription is required."),
    "premium_required": (402, "Payment Required", "This member benefit is Premium-only."),
    # 403 — authorization
    "forbidden": (403, "Forbidden", "You do not have access to this resource."),
    "invite_email_mismatch": (403, "Forbidden", "This invitation is for another email."),
    "invalid_unsubscribe_link": (400, "Invalid link", "This unsubscribe link is not valid."),
    "matching_consent_required": (
        422,
        "Matching consent required",
        "Tick the matching consent box to appear in this event's match list.",
    ),
    "not_a_participant": (403, "Forbidden", "Join by attending and opting in to matching."),
    # 404 — not found (split per resource)
    "not_found": (404, "Not Found", "Not found."),
    "event_not_found": (404, "Not Found", "Event not found."),
    "event_not_published": (404, "Not Found", "This event is not published."),
    "occurrence_not_found": (404, "Not Found", "Occurrence not found."),
    "registration_not_found": (404, "Not Found", "No matching registration."),
    "partner_not_found": (404, "Not Found", "Partner not found."),
    "user_not_found": (404, "Not Found", "User not found."),
    "offer_not_found": (404, "Not Found", "Offer not found."),
    "image_not_found": (404, "Not Found", "Image not found."),
    "invitation_not_found": (404, "Not Found", "Invitation not found."),
    "scraped_event_not_found": (404, "Not Found", "Scraped event not found."),
    "source_not_found": (404, "Not Found", "Ingestion source not found."),
    "subscription_not_found": (404, "Not Found", "Subscription not found."),
    "order_not_found": (404, "Not Found", "Order not found."),
    # The provider refused the refund; the order deliberately stays `paid` (ADR-088).
    "refund_failed": (502, "Bad Gateway", "The payment provider refused the refund."),
    "report_not_found": (404, "Not Found", "Report not found."),
    # 409 — conflicts
    "occurrence_cancelled": (409, "Conflict", "This date is cancelled."),
    "occurrence_has_participants": (
        409,
        "Conflict",
        "This date has registered participants; cancel it via the occurrence cancel flow.",
    ),
    "event_requires_occurrence": (
        422,
        "Validation Error",
        "An event must keep at least one date.",
    ),
    "event_sold_out": (409, "Conflict", "This date is sold out."),
    "not_registered": (409, "Conflict", "You are not registered."),
    "no_active_subscription": (409, "Conflict", "No active subscription to cancel."),
    "subscription_already_active": (
        409,
        "Conflict",
        "This account already has a running subscription.",
    ),
    "invalid_checkin_code": (409, "Conflict", "Invalid check-in code."),
    "already_reviewed": (409, "Conflict", "This item was already reviewed."),
    "invite_not_pending": (409, "Conflict", "Invitation already used."),
    "account_already_anonymized": (409, "Conflict", "This account is already deleted."),
    "report_already_resolved": (409, "Conflict", "This report was already handled."),
    # 410 — gone
    "invite_expired": (410, "Gone", "Invitation has expired."),
    # 422 — unprocessable
    "validation_error": (422, "Validation Error", "One or more fields are invalid."),
    "invalid_role": (422, "Unprocessable Entity", "Unknown role."),
    "invalid_status": (422, "Unprocessable Entity", "Invalid status."),
    "invalid_moderation_action": (
        422,
        "Unprocessable Entity",
        "Action must be dismiss|warn|suspend.",
    ),
    "invalid_plan": (422, "Unprocessable Entity", "Unknown plan."),
    "invalid_kind": (422, "Unprocessable Entity", "kind must be subscription|order."),
    "invalid_city": (422, "Unprocessable Entity", "Unknown city."),
    "invalid_category": (422, "Unprocessable Entity", "Invalid category."),
    "invalid_recurrence": (422, "Unprocessable Entity", "Unknown recurrence_type."),
    "invalid_offer_type": (422, "Unprocessable Entity", "Unknown offer_type."),
    "invalid_entity_type": (422, "Unprocessable Entity", "entity_type must be event|offer."),
    "invalid_relationship_type": (422, "Unprocessable Entity", "Unknown relationship_type."),
    "invalid_match_target": (422, "Unprocessable Entity", "Invalid match target."),
    "cannot_moderate_anonymous": (
        422,
        "Unprocessable Entity",
        "Anonymous attendees can't be blocked or reported.",
    ),
    "invalid_channel": (422, "Unprocessable Entity", "channel must be email|whatsapp."),
    "broadcast_body_required": (422, "Unprocessable Entity", "An email body is required."),
    "broadcast_template_required": (422, "Unprocessable Entity", "A template is required."),
    "invalid_locale": (422, "Unprocessable Entity", "Unsupported locale."),
    "invalid_arrival_situation": (422, "Unprocessable Entity", "Unknown arrival situation."),
    "adult_confirmation_required": (
        403,
        "Forbidden",
        "New accounts must confirm being 18 or older and accept the terms.",
    ),
    "code_invalid": (422, "Unprocessable Entity", "This code does not match."),
    "code_expired": (410, "Gone", "This code has expired."),
    "code_too_many_attempts": (429, "Too Many Requests", "Too many attempts; request a new code."),
    "code_resend_too_soon": (429, "Too Many Requests", "Wait 30 seconds before resending."),
    "invalid_onboarding_question": (422, "Unprocessable Entity", "Unknown onboarding question."),
    "invalid_onboarding_answer": (422, "Unprocessable Entity", "Invalid onboarding answer."),
    "onboarding_other_text_required": (422, "Unprocessable Entity", "Say what « Autre » means."),
    "invalid_tag": (422, "Unprocessable Entity", "Invalid keyword."),
    "draft_not_found": (404, "Not Found", "Draft not found."),
    "partner_payments_not_ready": (
        409,
        "Conflict",
        "The partner's Stripe account can't take payments yet.",
    ),
    "legal_document_outdated": (409, "Conflict", "A newer version of this document exists."),
    "invalid_legal_document": (422, "Unprocessable Entity", "Invalid legal document."),
    "invalid_export": (422, "Unprocessable Entity", "Invalid export."),
    "invalid_partner_document": (422, "Unprocessable Entity", "Invalid document."),
    "partner_document_not_found": (404, "Not Found", "Document not found."),
    "draft_already_submitted": (409, "Conflict", "This draft was already submitted."),
    "offer_draft_incomplete": (422, "Unprocessable Entity", "The offer is missing information."),
    "invalid_offer_draft": (422, "Unprocessable Entity", "Invalid offer."),
    "invalid_offer_kind": (422, "Unprocessable Entity", "Unknown offer type."),
    "invalid_partner_profile": (422, "Unprocessable Entity", "Invalid partner profile."),
    "partner_suspended": (
        409,
        "Conflict",
        "This partner is suspended: its content cannot be created or changed.",
    ),
    "partner_has_history": (
        409,
        "Conflict",
        "This partner has members, offers, sales or users: archive it instead.",
    ),
    "invalid_partner_status": (409, "Conflict", "Not possible in the partner's current status."),
    "invalid_partner_type": (422, "Unprocessable Entity", "Unknown partner type."),
    "invitation_not_pending": (409, "Conflict", "This invitation is no longer pending."),
    "invalid_siren": (422, "Unprocessable Entity", "SIREN must be 9 digits."),
    "invalid_vat_number": (422, "Unprocessable Entity", "Invalid intra-EU VAT number."),
    "invalid_billing_country": (422, "Unprocessable Entity", "Country must be an ISO code (FR)."),
    "invalid_onboarding_source": (422, "Unprocessable Entity", "Unknown answer source."),
    "onboarding_question_required": (
        422,
        "Unprocessable Entity",
        "This question cannot be skipped.",
    ),
    "invalid_contact_channel": (422, "Unprocessable Entity", "Unknown contact channel."),
    "partner_required": (422, "Unprocessable Entity", "partner_id is required."),
    "city_mismatch": (422, "Unprocessable Entity", "Event city must match the partner's city."),
    "missing_start": (422, "Unprocessable Entity", "Candidate has no start date."),
    "event_is_free": (422, "Unprocessable Entity", "This event is free; use register."),
    "event_not_free": (422, "Unprocessable Entity", "Paid event; use checkout."),
    "event_not_registerable": (
        422,
        "Unprocessable Entity",
        "This event is not run by NewHere; register on the organizer's page.",
    ),
    "event_has_participants": (
        409,
        "Conflict",
        "This event has registrations; archive it instead of deleting.",
    ),
    "offer_has_redemptions": (
        409,
        "Conflict",
        "This offer has been used; archive it instead of deleting.",
    ),
    "promo_invalid": (422, "Unprocessable Entity", "Invalid promo code."),
    "promo_expired": (422, "Unprocessable Entity", "Promo has expired."),
    "promo_exhausted": (422, "Unprocessable Entity", "Promo exhausted."),
    # 500 — server/config
    "internal_error": (500, "Internal Server Error", "An unexpected error occurred."),
    "no_active_city": (500, "Internal Server Error", "No active city is configured."),
    # 502 — upstream provider
    "payment_provider_error": (502, "Bad Gateway", "The payment provider rejected the request."),
}


def problem(code: str, detail: str | None = None, **extra: object) -> ProblemException:
    """Build a ProblemException from a catalog code. `detail` overrides the default."""
    status_code, title, default_detail = ERROR_CATALOG[code]
    return ProblemException(status_code, code, title, detail or default_detail, extra or None)
