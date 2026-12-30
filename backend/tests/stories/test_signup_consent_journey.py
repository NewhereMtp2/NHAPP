"""User stories — sign-up consent and guest purchases following the account (ADR-092).

Anchored on 08-acceptance-tests "Authentication & guest purchases (ADR-092)".
"""

from __future__ import annotations

import uuid

import pytest

from app.core.config import get_settings
from app.providers.auth import StubAuthProvider
from tests.conftest import Actor

pytestmark = pytest.mark.story


def _identity(client, email: str) -> Actor:
    token = StubAuthProvider(get_settings().jwt_secret).issue_token(uuid.uuid4(), email)
    return Actor(client, {"Authorization": f"Bearer {token}"})


def test_story_visitor_cannot_create_an_account_without_the_18_plus_box(client, make_city):
    """En tant que visiteur, je ne peux pas créer de compte sans cocher « J'ai 18 ans ou plus » et
    accepter les CGU ; une fois cochées, le compte est créé dans la langue choisie."""
    make_city()
    me = _identity(client, "minor-check@newhere.io")

    refused = me.post("/auth/sync")
    assert refused.status_code == 403
    assert refused.json()["code"] == "adult_confirmation_required"
    assert me.post("/auth/sync", {"adult_confirmed": True}).status_code == 403

    ok = me.post("/auth/sync", {"adult_confirmed": True, "terms_accepted": True, "locale": "es"})
    assert ok.status_code == 200 and ok.json()["locale"] == "es"
    # Re-login: an existing account is never blocked by the consent gate.
    assert me.post("/auth/sync").status_code == 200


def test_story_guest_buyer_finds_their_ticket_on_the_new_account(client, published_occurrence):
    """En tant qu'acheteur invité, quand je crée mon compte avec le même email, mon billet y est
    rattaché automatiquement."""
    occ = published_occurrence
    reg = client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Ana",
            "email": "Ana.Guest@example.com",
            "match_opt_in": False,
        },
    )
    assert reg.status_code == 200

    me = _identity(client, "ana.guest@example.com")
    me.post("/auth/sync", {"adult_confirmed": True, "terms_accepted": True})
    mine = me.get("/me/registrations").json()
    assert [r["occurrence_id"] for r in mine] == [str(occ.id)]


def test_story_member_links_a_ticket_bought_with_another_email(
    client, published_occurrence, signup, monkeypatch
):
    """En tant que membre connecté avec une autre adresse, je rattache mon billet via « Je ne
    trouve pas mon billet » : code à 6 chiffres envoyé à l'email d'achat, 5 essais maximum."""
    import app.services.purchase_linking as linking

    occ = published_occurrence
    client.post(
        f"/public/occurrences/{occ.id}/register",
        json={
            "adult_confirmed": True,
            "terms_accepted": True,
            "name": "Léo",
            "email": "leo.pro@example.com",
            "match_opt_in": False,
        },
    )
    me = signup("leo.perso@example.com")
    assert me.get("/me/registrations").json() == []

    monkeypatch.setattr(linking.secrets, "randbelow", lambda _: 123456)
    assert (
        me.post("/account/purchase-link/request", {"email": "leo.pro@example.com"}).status_code
        == 204
    )
    # « Renvoyer » is only active after 30 seconds.
    again = me.post("/account/purchase-link/request", {"email": "leo.pro@example.com"})
    assert again.json()["code"] == "code_resend_too_soon"

    wrong = me.post(
        "/account/purchase-link/confirm", {"email": "leo.pro@example.com", "code": "000000"}
    )
    assert wrong.json()["code"] == "code_invalid"

    done = me.post(
        "/account/purchase-link/confirm", {"email": "leo.pro@example.com", "code": "123456"}
    )
    assert done.status_code == 200 and done.json()["linked"] == 1
    assert [r["occurrence_id"] for r in me.get("/me/registrations").json()] == [str(occ.id)]

    # Single use.
    reused = me.post(
        "/account/purchase-link/confirm", {"email": "leo.pro@example.com", "code": "123456"}
    )
    assert reused.json()["code"] == "code_expired"


def test_story_purchase_link_code_locks_after_five_attempts(signup, monkeypatch):
    """En tant que membre, après 5 codes erronés je dois demander un nouveau code."""
    import app.services.purchase_linking as linking

    monkeypatch.setattr(linking.secrets, "randbelow", lambda _: 123456)
    me = signup("lockout@example.com")
    me.post("/account/purchase-link/request", {"email": "other@example.com"})
    codes = [
        me.post(
            "/account/purchase-link/confirm", {"email": "other@example.com", "code": "999999"}
        ).json()["code"]
        for _ in range(5)
    ]
    assert codes == ["code_invalid"] * 4 + ["code_too_many_attempts"]
    right = me.post(
        "/account/purchase-link/confirm", {"email": "other@example.com", "code": "123456"}
    )
    assert right.json()["code"] == "code_too_many_attempts"


def _google_identity(client, email: str, picture: str) -> Actor:
    import jwt

    token = jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "email": email,
            "user_metadata": {"full_name": "Gaby Google", "avatar_url": picture},
            "app_metadata": {"provider": "google"},
        },
        get_settings().jwt_secret,
        algorithm="HS256",
    )
    return Actor(client, {"Authorization": f"Bearer {token}"})


def test_story_google_member_sees_their_google_photo(client, make_city):
    """En tant que membre connecté avec Google, ma photo de profil Google s'affiche sur mon compte,
    sans écraser une photo que j'aurais téléversée moi-même."""
    make_city()
    pic = "https://lh3.googleusercontent.com/a/photo-gaby"
    me = _google_identity(client, "gaby@example.com", pic)

    synced = me.post("/auth/sync", {"adult_confirmed": True, "terms_accepted": True})
    assert synced.status_code == 200
    assert synced.json()["avatar_url"] == pic
    assert synced.json()["display_name"] == "Gaby Google"
    assert me.get("/me").json()["avatar_url"] == pic

    # A non-https value is ignored.
    other = _google_identity(client, "plain@example.com", "http://example.com/p.png")
    assert (
        other.post("/auth/sync", {"adult_confirmed": True, "terms_accepted": True}).json()[
            "avatar_url"
        ]
        is None
    )
