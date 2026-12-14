"""Arrival profile referential + A1 onboarding (ADR-091).

Five questions, stored once per member on `user_profiles` and read by both entry doors (A1 direct
sign-up, B1 partner purchase activation, B3 matching). Every answer is saved as soon as it is given,
with its source; an answered question is never asked again, whatever the door. The onboarding state
is derived from the profile — there is no separate "onboarding" table — so resuming exactly where
the member left off is simply "first unanswered question".

Arrival status (not yet arrived / arrived < 3 months / > 3 months) is never asked: it is computed
from `arrival_month` at read time, so it is always current.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any

from app.core.analytics import track
from app.core.errors import problem
from app.models.user import User, UserProfile

# Order = screen order A1-4 → A1-8. Q4 (languages) is stored on `spoken_languages`.
QUESTION_KEYS = ("arrival_month", "situation", "districts", "languages", "priority_needs")
OPTIONAL_KEYS = frozenset({"districts"})  # the only one with "Passer"
ANSWER_SOURCES = ("onboarding_a1", "activation_b1", "matching_b3", "profile")

SITUATIONS = ("student", "employee", "self_employed", "job_seeker", "family", "retired", "other")
OTHER = "other"  # « Autre »: needs a free-text precision (ADR-101)
MAX_OTHER_TEXT = 200
LANGUAGES = ("fr", "en", "es")  # + free text ("Autre")
PRIORITY_NEEDS = ("housing", "paperwork", "health", "mobility", "employment", "social", "other")
MAX_PRIORITY_NEEDS = 3
UNKNOWN_DISTRICT = "unknown"  # « Je ne sais pas encore »
MONTHS_BACK, MONTHS_AHEAD = 24, 12
RECENT_ARRIVAL_MONTHS = 3

# Proper nouns: displayed as-is in every locale, so the name is the stored value.
DISTRICT_SECTORS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Centre", ("Écusson", "Comédie", "Beaux-Arts", "Boutonnet", "Figuerolles", "Gambetta",
                "Gares", "Les Arceaux", "Les Aubes")),
    ("Port Marianne", ("Richter", "Antigone", "Grammont", "La Pompignane", "Le Millénaire")),
    ("Hôpitaux-Facultés", ("Aiguelongue", "Plan des 4 Seigneurs", "Euromédecine")),
    ("Les Cévennes", ("Alco", "La Chamberte", "La Martelle", "Le Petit Bard")),
    ("Mosson", ("La Paillade", "Les Hauts de Massane", "Celleneuve")),
    ("Prés d'Arènes", ("Aiguerelles", "Saint-Martin", "Tournezy")),
    ("Croix d'Argent", ("Estanove", "Lemasson", "Pas du Loup", "Bagatelle", "Mas Drevon")),
    ("Communes de la Métropole", (
        "Baillargues", "Beaulieu", "Castelnau-le-Lez", "Castries", "Clapiers", "Cournonsec",
        "Cournonterral", "Le Crès", "Fabrègues", "Grabels", "Jacou", "Juvignac", "Lattes",
        "Lavérune", "Montaud", "Montferrier-sur-Lez", "Murviel-lès-Montpellier", "Pérols",
        "Pignan", "Prades-le-Lez", "Restinclières", "Saint-Brès", "Saint-Drézéry",
        "Saint-Geniès-des-Mourgues", "Saint-Georges-d'Orques", "Saint-Jean-de-Védas", "Saussan",
        "Sussargues", "Vendargues", "Villeneuve-lès-Maguelone",
    )),
)  # fmt: skip
ALL_DISTRICTS = frozenset(d for _, ds in DISTRICT_SECTORS for d in ds)


def _month_index(d: date) -> int:
    return d.year * 12 + d.month - 1


def _today() -> date:
    return datetime.now(UTC).date()


def arrival_status(arrival_month: date | None, today: date | None = None) -> str | None:
    """'not_arrived' | 'recent' (< 3 months) | 'settled', computed — never asked (ADR-091)."""
    if arrival_month is None:
        return None
    delta = _month_index(today or _today()) - _month_index(arrival_month)
    if delta < 0:
        return "not_arrived"
    return "recent" if delta < RECENT_ARRIVAL_MONTHS else "settled"


def is_answered(profile: UserProfile, key: str) -> bool:
    if key == "arrival_month":
        return profile.arrival_month is not None
    if key == "situation":
        return bool(profile.situations)
    if key == "districts":
        return bool(profile.districts) or bool(profile.districts_skipped)
    if key == "languages":
        return bool(profile.spoken_languages)
    if key == "priority_needs":
        return bool(profile.priority_needs)
    raise problem("invalid_onboarding_question")


def state(profile: UserProfile) -> dict:
    questions = [
        {
            "key": k,
            "required": k not in OPTIONAL_KEYS,
            "answered": is_answered(profile, k),
            "skipped": k == "districts" and bool(profile.districts_skipped),
        }
        for k in QUESTION_KEYS
    ]
    remaining = [q["key"] for q in questions if not q["answered"]]
    return {
        "questions": questions,
        "next_key": remaining[0] if remaining else None,
        "answered_count": len(QUESTION_KEYS) - len(remaining),
        "total": len(QUESTION_KEYS),
        "remaining": len(remaining),
        "completed": not remaining,
        "completed_at": profile.onboarding_completed_at,
        "arrival_status": arrival_status(profile.arrival_month),
    }


def _strings(value: Any) -> list[str]:
    if not isinstance(value, list) or not all(isinstance(v, str) and v.strip() for v in value):
        raise problem("invalid_onboarding_answer", "Expected a non-empty list of strings.")
    out = list(dict.fromkeys(v.strip() for v in value))
    if not out:
        raise problem("invalid_onboarding_answer", "At least one value is required.")
    return out


def _parse_month(value: Any) -> date:
    """'YYYY-MM' (or a full ISO date), clamped to the 24-back / 12-ahead window."""
    try:
        year, month = (int(p) for p in str(value).split("-")[:2])
        month_start = date(year, month, 1)
    except (TypeError, ValueError):
        raise problem("invalid_onboarding_answer", "arrival_month must be YYYY-MM.") from None
    delta = _month_index(month_start) - _month_index(_today())
    if not -MONTHS_BACK <= delta <= MONTHS_AHEAD:
        raise problem("invalid_onboarding_answer", "arrival_month is out of range.")
    return month_start


def _validate_subset(values: list[str], allowed) -> list[str]:
    unknown = [v for v in values if v not in allowed]
    if unknown:
        raise problem("invalid_onboarding_answer", f"Unknown values: {', '.join(unknown)}")
    return values


def _other_text(values: list[str], other_text: str | None) -> str | None:
    """« Autre » must come with what the member means by it; the text is dropped otherwise."""
    if OTHER not in values:
        return None
    text = (other_text or "").strip()
    if not text:
        raise problem("onboarding_other_text_required", "Please say what « Autre » means.")
    if len(text) > MAX_OTHER_TEXT:
        raise problem("invalid_onboarding_answer", "Free text is 200 characters max.")
    return text


def apply_answer(
    profile: UserProfile, key: str, value: Any, *, skipped: bool, other_text: str | None = None
) -> None:
    if key not in QUESTION_KEYS:
        raise problem("invalid_onboarding_question")
    if skipped:
        if key not in OPTIONAL_KEYS:
            raise problem("onboarding_question_required")
        profile.districts, profile.districts_skipped = [], True
        return
    if key == "arrival_month":
        profile.arrival_month = _parse_month(value)
    elif key == "situation":
        values = _validate_subset(_strings(value), SITUATIONS)
        profile.situation_other = _other_text(values, other_text)
        profile.situations = values
    elif key == "districts":
        values = _validate_subset(_strings(value), ALL_DISTRICTS | {UNKNOWN_DISTRICT})
        if UNKNOWN_DISTRICT in values:
            values = [UNKNOWN_DISTRICT]  # « Je ne sais pas encore » is exclusive
        profile.districts, profile.districts_skipped = values, False
    elif key == "languages":
        values = _strings(value)
        if any(len(v) > 40 for v in values):
            raise problem("invalid_onboarding_answer", "Language names are 40 characters max.")
        profile.spoken_languages = values
    elif key == "priority_needs":
        values = _validate_subset(_strings(value), PRIORITY_NEEDS)
        if len(values) > MAX_PRIORITY_NEEDS:
            raise problem("invalid_onboarding_answer", "At most 3 priority needs.")
        profile.priority_needs_other = _other_text(values, other_text)
        profile.priority_needs = values


def answer(
    profile: UserProfile,
    user: User,
    key: str,
    value: Any,
    *,
    skipped: bool,
    source: str,
    other_text: str | None = None,
) -> dict:
    """Save one answer immediately (resume is free), record its source, and stamp completion
    the first time every question is answered or skipped."""
    if source not in ANSWER_SOURCES:
        raise problem("invalid_onboarding_source")
    apply_answer(profile, key, value, skipped=skipped, other_text=other_text)
    profile.answer_sources = {**(profile.answer_sources or {}), key: source}
    track(
        "onboarding_question_skipped" if skipped else "onboarding_question_answered",
        {"user_id": str(user.id), "question_key": key, "source": source},
    )
    current = state(profile)
    if current["completed"] and profile.onboarding_completed_at is None:
        now = datetime.now(UTC)
        profile.onboarding_completed_at = now
        door = "A" if source in ("onboarding_a1", "profile") else "B"
        track(
            "profile_completed",
            {
                "user_id": str(user.id),
                "door": door,
                "delay_seconds": int((now - user.created_at).total_seconds())
                if user.created_at
                else None,
            },
        )
        current["completed_at"] = now
    return current
