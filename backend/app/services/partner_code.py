"""Partner code (SPEC admin-partenaires, ADR-111): the value of `?ref=` and of the code typed at
signup. 4 to 8 letters taken from the partner's name + 2 digits, upper case (e.g. `MARINA27`).
The added digits avoid 0 and 1 so they cannot be read as O and I. Generated once at creation and
never changed; the unique constraint on `partners.ref_code` is the final arbiter."""

from __future__ import annotations

import re
import secrets
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session

DIGITS = "23456789"
# Letters used to pad a short name. O and I are left out of the added part.
PAD_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"
_MAX_TRIES = 50


def normalize_code(raw: str | None) -> str:
    """A typed or linked code, compared without case and spaces."""
    return re.sub(r"\s+", "", raw or "").upper()


def _letters(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    letters = re.sub(r"[^A-Za-z]", "", ascii_name).upper()[:8]
    while len(letters) < 4:
        letters += secrets.choice(PAD_LETTERS)
    return letters


def candidate(name: str) -> str:
    return _letters(name) + "".join(secrets.choice(DIGITS) for _ in range(2))


def generate_partner_code(db: Session, name: str) -> str:
    """A code not used by any partner yet. After many collisions on the same letters (a very
    common name), the letters are shortened so more digits combinations open up."""
    from app.models.organization import Partner

    for attempt in range(_MAX_TRIES):
        code = candidate(name)
        if attempt >= 20:
            code = _letters(name)[:4] + secrets.choice(PAD_LETTERS) + code[-2:]
        if db.scalar(select(Partner.id).where(Partner.ref_code == code)) is None:
            return code
    raise RuntimeError("could not generate a unique partner code")
