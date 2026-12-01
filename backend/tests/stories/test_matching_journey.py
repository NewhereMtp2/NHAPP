"""User stories — post-event matching foundations (M8, ADR-024/047)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models.event import EventOccurrence
from app.models.match import MatchAccessToken
from app.models.notification import Notification

pytestmark = pytest.mark.story


def _subscribed_member(signup, email: str):
    me = signup(email)
    sub = me.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    me.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    me.patch("/profile", {"city_slug": "montpellier"})
    return me


def test_story_attendees_who_opted_in_see_each_other(db, signup, published_occurrence):
    """Deux participants ayant opté pour le matching et présents se voient mutuellement dans la
    liste post-event (avec l'avatar du compte) ; un présent non opté est exclu et ne peut pas
    voir la liste."""
    from app.models.user import User

    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-m@newhere.io")
    bob = _subscribed_member(signup, "bob-m@newhere.io")
    carol = _subscribed_member(signup, "carol-m@newhere.io")

    # Bob a une photo de profil → elle doit apparaître dans la liste de rencontres (ADR-024).
    bob_id = uuid.UUID(bob.get("/me").json()["id"])
    db.get(User, bob_id).avatar_url = "https://cdn.example/bob.png"
    db.flush()

    # Alice & Bob opt into matching; Carol does not.
    alice.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    bob.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    carol.post(f"/occurrences/{occ.id}/register", {"match_opt_in": False})

    # Everyone checks in via the QR code.
    for m in (alice, bob, carol):
        assert (
            m.post(
                f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code}
            ).status_code
            == 200
        )

    # Alice sees exactly Bob (matchable), not Carol (opted out), nor herself.
    listed = alice.get(f"/occurrences/{occ.id}/participants")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["display_name"] == bob.get("/me").json()["display_name"]
    assert listed.json()[0]["avatar_url"] == "https://cdn.example/bob.png"

    # Carol opted out → she is not a matchable participant and cannot view the list.
    refused = carol.get(f"/occurrences/{occ.id}/participants")
    assert refused.status_code == 403
    assert refused.json()["code"] == "not_a_participant"


def test_story_non_attendee_cannot_see_participants(signup, published_occurrence):
    """Un abonné qui n'a pas participé ne peut pas voir la liste de rencontres."""
    occ = published_occurrence
    outsider = _subscribed_member(signup, "outsider@newhere.io")
    refused = outsider.get(f"/occurrences/{occ.id}/participants")
    assert refused.status_code == 403
    assert refused.json()["code"] == "not_a_participant"


def test_story_attendee_rates_the_occurrence(signup, published_occurrence):
    """Un participant pointé note l'occurrence 1-5 (ADR-027) ; un non-participant est refusé.
    La note ne nécessite pas d'avoir opté pour le matching."""
    occ = published_occurrence
    member = _subscribed_member(signup, "rater@newhere.io")
    member.post(f"/occurrences/{occ.id}/register", {"match_opt_in": False})  # pas de matching
    member.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})

    rated = member.post(f"/occurrences/{occ.id}/rate", {"rating": 5, "comment": "Super soirée"})
    assert rated.status_code == 200, rated.text
    assert rated.json()["rating"] == 5 and rated.json()["comment"] == "Super soirée"

    # Une note hors bornes est rejetée (validation Pydantic).
    assert member.post(f"/occurrences/{occ.id}/rate", {"rating": 9}).status_code == 422

    # Un abonné qui n'a pas participé ne peut pas noter.
    outsider = _subscribed_member(signup, "ghost@newhere.io")
    refused = outsider.post(f"/occurrences/{occ.id}/rate", {"rating": 4})
    assert refused.status_code == 403 and refused.json()["code"] == "not_a_participant"


def test_story_anonymous_attendee_gets_match_invite(
    db, client, actor, make_user, grant_role, published_occurrence
):
    """Un participant anonyme (iframe, opté pour le matching) reçoit, après l'événement, un
    magic-link scopé par email pour rejoindre les rencontres sans compte (ADR-024)."""
    occ = published_occurrence

    # Inscription anonyme (opt-in matching) via l'iframe public.
    reg = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "guest@ex.com",
            "match_opt_in": True,
        },
    )
    reg_id = reg.json()["id"]

    # L'organisateur le pointe présent → participant anonyme matchable.
    admin = make_user("mgr@newhere.io")
    grant_role(admin, "super_admin")
    a = actor(admin)
    marked = a.post(
        f"/occurrences/{occ.id}/attendance", {"participant_id": reg_id, "status": "attended"}
    )
    assert marked.status_code == 200

    # L'organisateur envoie les magic-links aux anonymes → 1 token créé, portant son email.
    invites = a.post(f"/occurrences/{occ.id}/match-invites")
    assert invites.status_code == 200 and invites.json()["sent"] == 1
    tokens = db.execute(select(MatchAccessToken)).scalars().all()
    assert len(tokens) == 1 and tokens[0].email == "guest@ex.com"

    # Idempotent : un token actif existe déjà → 0 nouvel envoi.
    assert a.post(f"/occurrences/{occ.id}/match-invites").json()["sent"] == 0


def test_story_anonymous_matches_via_magic_link(
    db, client, signup, actor, make_user, grant_role, published_occurrence
):
    """Via son magic-link scopé (sans compte, hors gate), un participant anonyme voit les autres
    et matche avec un membre qui a réciproqué (ADR-024)."""
    occ = published_occurrence

    # Un membre (compte) opté + présent.
    member = _subscribed_member(signup, "acct@newhere.io")
    _attend_opted_in(member, occ)

    # Un anonyme opté + pointé présent par l'organisateur, qui lui envoie son magic-link.
    anon_reg = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "g@ex.com",
            "match_opt_in": True,
        },
    ).json()["id"]
    admin = make_user("mgr2@newhere.io")
    grant_role(admin, "super_admin")
    a = actor(admin)
    a.post(f"/occurrences/{occ.id}/attendance", {"participant_id": anon_reg, "status": "attended"})
    a.post(f"/occurrences/{occ.id}/match-invites")
    token = db.execute(select(MatchAccessToken.token)).scalar_one()

    # L'anonyme ouvre le lien → voit le membre (et seulement lui).
    view = client.get(f"/match/access?token={token}")
    assert view.status_code == 200
    others = view.json()["participants"]
    assert len(others) == 1
    member_pid = others[0]["participant_id"]
    my_pid = view.json()["participant_id"]

    # Le membre exprime une intention vers l'anonyme : pas encore réciproque.
    first = member.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": my_pid, "relationship_type": "friend"},
    )
    assert first.json()["matched"] is False

    # L'anonyme réciproque via la surface token → match créé.
    second = client.post(
        f"/match/access/match-intents?token={token}",
        json={"to_participant_id": member_pid, "relationship_type": "pro"},
    )
    assert second.status_code == 200 and second.json()["matched"] is True

    # Étape 2 : le compte a une notif `match` en base ; l'anonyme est notifié par email direct
    # (pas de row `notifications`, car user-keyed) → exactement 1 row de type 'match'.
    match_rows = (
        db.execute(select(Notification).where(Notification.type == "match")).scalars().all()
    )
    assert len(match_rows) == 1

    # Un token invalide est rejeté (typé).
    bad = client.get("/match/access?token=nope")
    assert bad.status_code == 401 and bad.json()["code"] == "invalid_match_token"


def test_story_member_blocks_and_reports(
    db, signup, actor, make_user, grant_role, published_occurrence
):
    """En tant que membre, je peux bloquer un participant (il disparaît du matching dans les deux
    sens) et le signaler ; le signalement apparaît dans la file de modération admin (ADR-024)."""
    occ = published_occurrence
    a = _subscribed_member(signup, "alice-x@newhere.io")
    _attend_opted_in(a, occ)
    b = _subscribed_member(signup, "bob-x@newhere.io")
    _attend_opted_in(b, occ)

    b_pid = a.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    # A bloque B → B disparaît de la liste de A, et A de celle de B.
    assert a.post(f"/occurrences/{occ.id}/participants/{b_pid}/block").status_code == 204
    assert a.get(f"/occurrences/{occ.id}/participants").json() == []
    assert b.get(f"/occurrences/{occ.id}/participants").json() == []

    # A ne peut plus exprimer d'intention vers B.
    blocked = a.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": b_pid, "relationship_type": "friend"},
    )
    assert blocked.status_code == 422 and blocked.json()["code"] == "invalid_match_target"

    # A signale B → ça remonte dans la file de modération admin.
    assert (
        a.post(f"/occurrences/{occ.id}/participants/{b_pid}/report", {"reason": "spam"}).status_code
        == 204
    )
    admin = make_user("mod@newhere.io")
    grant_role(admin, "super_admin")
    reports = actor(admin).get("/admin/reports")
    assert reports.status_code == 200 and len(reports.json()) == 1
    assert reports.json()[0]["reported_email"] == "bob-x@newhere.io"
    assert reports.json()[0]["reason"] == "spam"


def _attend_opted_in(member, occ):
    member.post(f"/occurrences/{occ.id}/register", {"match_opt_in": True})
    member.post(f"/occurrences/{occ.id}/check-in", {"checkin_code": occ.checkin_code})


def test_story_reciprocal_intents_create_a_match_and_notify(db, signup, published_occurrence):
    """Deux participants opt-in : quand leurs intentions se répondent, un match est créé et chacun
    reçoit une notification localisée (ADR-024)."""
    from app.models.user import User

    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-r@newhere.io")
    bob = _subscribed_member(signup, "bob-r@newhere.io")
    db.get(User, uuid.UUID(bob.get("/me").json()["id"])).avatar_url = "https://cdn.example/b.png"
    db.flush()
    _attend_opted_in(alice, occ)
    _attend_opted_in(bob, occ)

    bob_pid = alice.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
    alice_pid = bob.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    # Alice → Bob (friend): not reciprocal yet.
    first = alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "friend"},
    )
    assert first.status_code == 200 and first.json()["matched"] is False

    # Bob → Alice (pro): reciprocal → match created.
    second = bob.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "pro"},
    )
    assert second.status_code == 200, second.text
    assert second.json()["matched"] is True
    assert second.json()["match_id"] is not None

    # Both account-linked participants got a localized 'match' notification.
    match_notifs = (
        db.execute(select(Notification).where(Notification.type == "match")).scalars().all()
    )
    assert len(match_notifs) == 2

    # Both sides now see the connection. Alice chose friend, Bob chose pro — a mismatch, so both
    # see a plain "friend" connection and NEITHER can see the other's actual choice (ADR-024).
    alice_matches = alice.get("/matches").json()
    bob_matches = bob.get("/matches").json()
    assert len(alice_matches) == 1 and len(bob_matches) == 1
    assert alice_matches[0]["display_type"] == "friend"
    assert bob_matches[0]["display_type"] == "friend"
    assert "their_type" not in alice_matches[0]  # the other's choice is never sent
    # Alice's match card shows Bob's avatar (ADR-024).
    assert alice_matches[0]["avatar_url"] == "https://cdn.example/b.png"


def test_story_perfect_agreement_shows_the_shared_type(db, signup, published_occurrence):
    """Deux participants qui choisissent le MÊME type (ici romantique) voient ce type réel ; c'est
    le seul cas où le type s'affiche, sinon c'est « ami » (ADR-024)."""
    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-perfect@newhere.io")
    bob = _subscribed_member(signup, "bob-perfect@newhere.io")
    _attend_opted_in(alice, occ)
    _attend_opted_in(bob, occ)
    bob_pid = alice.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]
    alice_pid = bob.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "romantic"},
    )
    bob.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "romantic"},
    )
    assert alice.get("/matches").json()[0]["display_type"] == "romantic"
    assert bob.get("/matches").json()[0]["display_type"] == "romantic"


def test_story_match_intent_rejects_bad_input(db, signup, published_occurrence):
    """Une intention avec un type inconnu ou vers un non-participant est refusée (typée)."""
    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-b@newhere.io")
    bob = _subscribed_member(signup, "bob-b@newhere.io")
    _attend_opted_in(alice, occ)
    _attend_opted_in(bob, occ)
    bob_pid = alice.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    bad_type = alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "soulmate"},
    )
    assert bad_type.status_code == 422 and bad_type.json()["code"] == "invalid_relationship_type"

    bad_target = alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": str(uuid.uuid4()), "relationship_type": "friend"},
    )
    assert bad_target.status_code == 422 and bad_target.json()["code"] == "invalid_match_target"


def test_story_match_prompt_notifies_account_and_anonymous(
    db, client, signup, actor, make_user, grant_role, published_occurrence
):
    """L'organisateur déclenche le prompt post-event « tu peux matcher » : le compte reçoit une
    notif `match_prompt`, l'anonyme son magic-link ; re-déclencher ne renvoie rien (ADR-050)."""
    occ = published_occurrence
    member = _subscribed_member(signup, "prompted@newhere.io")
    _attend_opted_in(member, occ)  # compte matchable
    anon_reg = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Guest",
            "email": "g2@ex.com",
            "match_opt_in": True,
        },
    ).json()["id"]
    admin = make_user("orga@newhere.io")
    grant_role(admin, "super_admin")
    a = actor(admin)
    a.post(f"/occurrences/{occ.id}/attendance", {"participant_id": anon_reg, "status": "attended"})

    resp = a.post(f"/occurrences/{occ.id}/match-invites")
    assert resp.status_code == 200 and resp.json()["sent"] == 2

    me_id = uuid.UUID(member.get("/me").json()["id"])
    prompts = (
        db.execute(
            select(Notification).where(
                Notification.type == "match_prompt", Notification.user_id == me_id
            )
        )
        .scalars()
        .all()
    )
    assert len(prompts) == 1  # compte prompté
    assert db.execute(select(MatchAccessToken)).scalars().first() is not None  # anonyme prompté

    assert a.post(f"/occurrences/{occ.id}/match-invites").json()["sent"] == 0  # idempotent


def test_story_match_prompt_auto_sweep(db, client, signup, published_occurrence):
    """Le balayage interne (cron du lendemain) prompte les occurrences finies depuis ≥ délai
    et ignore celles encore à venir ; idempotent (ADR-050)."""
    occ = published_occurrence
    member = _subscribed_member(signup, "sweep@newhere.io")
    _attend_opted_in(member, occ)  # compte matchable, non encore prompté

    # On bascule l'occurrence « hier » (sinon publiée dans le futur → pas due).
    occ_row = db.get(EventOccurrence, uuid.UUID(occ.id))
    occ_row.start_at = datetime.now(UTC) - timedelta(days=2)
    occ_row.end_at = datetime.now(UTC) - timedelta(days=2)
    db.flush()

    headers = {"X-Internal-Key": get_settings().internal_api_key}
    run = client.post("/internal/match-prompts/run", headers=headers)
    assert run.status_code == 200
    assert run.json() == {"occurrences": 1, "sent": 1}

    # Re-run : déjà prompté → rien.
    assert client.post("/internal/match-prompts/run", headers=headers).json()["sent"] == 0


def test_story_my_rating_is_returned_with_my_registration(signup, published_occurrence):
    """Membre : la note que j'ai donnée est rendue par « Mes inscriptions », donc revenir sur
    l'événement la réaffiche au lieu de me la redemander comme si de rien n'était (ADR-027)."""
    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-rating@newhere.io")
    _attend_opted_in(alice, occ)

    def my_row():
        rows = alice.get("/me/registrations").json()
        return next(r for r in rows if r["occurrence_id"] == occ.id)

    assert my_row()["event_rating"] is None

    assert alice.post(f"/occurrences/{occ.id}/rate", {"rating": 4}).status_code == 200
    assert my_row()["event_rating"] == 4


def test_story_my_intent_is_returned_and_changeable(signup, published_occurrence):
    """Membre : mon choix ami/pro/romantique est rendu par la liste de participants (il survit à
    la navigation) et je peux en changer — y compris après un match, sans que `matches` et
    `match_intents` divergent."""
    occ = published_occurrence
    alice = _subscribed_member(signup, "alice-intent@newhere.io")
    bob = _subscribed_member(signup, "bob-intent@newhere.io")
    _attend_opted_in(alice, occ)
    _attend_opted_in(bob, occ)

    def alice_sees_bob():
        return alice.get(f"/occurrences/{occ.id}/participants").json()[0]

    bob_pid = alice_sees_bob()["participant_id"]
    alice_pid = bob.get(f"/occurrences/{occ.id}/participants").json()[0]["participant_id"]

    assert alice_sees_bob()["my_intent"] is None and alice_sees_bob()["matched"] is False

    # J'exprime « ami » → l'API me le renvoie (pas de match : Bob n'a rien exprimé).
    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "friend"},
    )
    assert alice_sees_bob()["my_intent"] == "friend" and alice_sees_bob()["matched"] is False

    # Je change d'avis → le nouveau choix remplace l'ancien.
    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "pro"},
    )
    assert alice_sees_bob()["my_intent"] == "pro"

    # Bob répond → match réciproque, visible des deux côtés.
    reciprocal = bob.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": alice_pid, "relationship_type": "friend"},
    )
    assert reciprocal.json()["matched"] is True
    assert alice_sees_bob()["matched"] is True

    # Changer de type après le match tient `matches` en phase avec `match_intents`.
    alice.post(
        f"/occurrences/{occ.id}/match-intents",
        {"to_participant_id": bob_pid, "relationship_type": "romantic"},
    )
    assert alice_sees_bob()["my_intent"] == "romantic"
    # Alice romantique vs Bob ami → désaccord, donc « ami » côté affichage (le vrai choix de
    # chacun n'est jamais exposé, ADR-024). Le match reste unique et présent.
    matches = alice.get("/matches").json()
    assert len(matches) == 1 and matches[0]["display_type"] == "friend"


def _publish_free_occurrence(client, db, make_user, grant_role, auth_headers, city, title):
    """A second published free event in the same city, returning (occurrence_id, checkin_code)."""
    admin = make_user(f"{title.lower().replace(' ', '-')}-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    resp = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": title,
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=9)).isoformat(),
            "status": "published",
            "capacity": 50,
        },
    )
    assert resp.status_code == 201, resp.text
    occ_id = resp.json()["occurrences"][0]["id"]
    code = db.execute(
        select(EventOccurrence.checkin_code).where(EventOccurrence.id == uuid.UUID(occ_id))
    ).scalar_one()
    return occ_id, code


def test_story_no_rematch_across_events(
    client, db, make_user, grant_role, auth_headers, published_occurrence, signup
):
    """Deux personnes déjà matchées lors d'un événement ne se voient plus proposer de rematcher à
    l'événement suivant : elles apparaissent en « match déjà fait » (ADR-024)."""
    occ1 = published_occurrence
    occ2_id, occ2_code = _publish_free_occurrence(
        client, db, make_user, grant_role, auth_headers, occ1.city, "Second Event"
    )

    alice = _subscribed_member(signup, "alice-dedup@newhere.io")
    bob = _subscribed_member(signup, "bob-dedup@newhere.io")
    for m in (alice, bob):
        _attend_opted_in(m, occ1)
        m.post(f"/occurrences/{occ2_id}/register", {"match_opt_in": True})
        m.post(f"/occurrences/{occ2_id}/check-in", {"checkin_code": occ2_code})

    # Ils matchent sur le premier événement.
    bob_pid1 = alice.get(f"/occurrences/{occ1.id}/participants").json()[0]["participant_id"]
    alice_pid1 = bob.get(f"/occurrences/{occ1.id}/participants").json()[0]["participant_id"]
    alice.post(
        f"/occurrences/{occ1.id}/match-intents",
        {"to_participant_id": bob_pid1, "relationship_type": "friend"},
    )
    matched = bob.post(
        f"/occurrences/{occ1.id}/match-intents",
        {"to_participant_id": alice_pid1, "relationship_type": "friend"},
    )
    assert matched.json()["matched"] is True

    # Sur le SECOND événement, Bob apparaît en « match déjà fait » et n'est plus à rematcher.
    on_occ2 = alice.get(f"/occurrences/{occ2_id}/participants").json()[0]
    assert on_occ2["already_matched"] is True
    assert on_occ2["matched"] is False  # pas de match sur cette occurrence-ci

    # Sur le premier (celui du match), c'est `matched` (cette occurrence), pas `already_matched`.
    on_occ1 = alice.get(f"/occurrences/{occ1.id}/participants").json()[0]
    assert on_occ1["matched"] is True and on_occ1["already_matched"] is False
