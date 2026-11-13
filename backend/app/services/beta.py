"""Beta intake questionnaire (ADR-090): one free-form answers document per member, written right
after sign-up, so beta feedback can be tied back to who the tester is. Not part of the final
product — removing it is dropping this module, its routes and the table."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.authz import filter_by_city
from app.core.errors import problem
from app.models.user import ARRIVAL_SITUATIONS, BetaSurveyResponse, User, UserProfile

_MAX_BYTES = 20_000  # a filled questionnaire is ~1-2 KB; refuse anything absurd


def save_survey(db: Session, user: User, answers: dict[str, Any]) -> BetaSurveyResponse:
    if len(json.dumps(answers, ensure_ascii=False)) > _MAX_BYTES:
        raise problem("validation_error", "Questionnaire answers are too large.")
    row = db.execute(
        select(BetaSurveyResponse).where(BetaSurveyResponse.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        row = BetaSurveyResponse(user_id=user.id, city_id=user.city_id, answers=answers)
        db.add(row)
    else:
        row.answers = answers
    # The questionnaire asks where the tester stands in their move: seed the profile with it so
    # they don't answer twice (still editable from the profile).
    situation = answers.get("arrival_situation")
    if situation in ARRIVAL_SITUATIONS:
        profile = db.get(UserProfile, user.id)
        if profile is None:
            profile = UserProfile(user_id=user.id)
            db.add(profile)
        if profile.arrival_situation is None:
            profile.arrival_situation = situation
    db.flush()
    return row


def get_survey(db: Session, user_id) -> BetaSurveyResponse | None:
    return db.execute(
        select(BetaSurveyResponse).where(BetaSurveyResponse.user_id == user_id)
    ).scalar_one_or_none()


def list_surveys(db: Session, current_user: CurrentUser) -> list[tuple[BetaSurveyResponse, User]]:
    stmt = (
        select(BetaSurveyResponse, User)
        .join(User, User.id == BetaSurveyResponse.user_id)
        .where(User.status == "active")
        .order_by(BetaSurveyResponse.created_at.desc())
    )
    stmt = filter_by_city(stmt, BetaSurveyResponse, current_user)
    return [(r, u) for r, u in db.execute(stmt).all()]
