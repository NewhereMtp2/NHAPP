"""User stories — the back-office can actually open a member (ADR-080).

Anchored to 08-acceptance-tests.md → "RBAC" / "Privacy / GDPR".

The 2026-08-17 audit: "/admin/members affiche email / abonnement / inscriptions / rôles, et c'est
tout : aucune ligne n'est cliquable. Pendant une bêta, votre principal travail sera de comprendre
ce que fait chaque testeur. Cet écran ne vous le permettra pas."
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from app.db.seed import seed_categories

pytestmark = pytest.mark.story


def test_story_admin_opens_a_member_sheet_and_sees_the_whole_account(
    db, client, actor, make_city, make_user, grant_role, auth_headers, signup
):
    """En tant qu'admin, j'ouvre la fiche d'un membre et je vois son profil, ses abonnements,
    ses inscriptions et ses signalements en un écran — sans requêter la base (ADR-080)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("sheet-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    ev = client.post(
        "/events",
        headers=auth_headers(admin),
        json={
            "title": "Balade urbaine",
            "city_id": str(city.id),
            "category_slugs": ["concert"],
            "primary_category_slug": "concert",
            "recurrence_type": "none",
            "start_at": (datetime.now(UTC) + timedelta(days=3)).isoformat(),
            "status": "published",
        },
    ).json()
    occ_id = ev["occurrences"][0]["id"]

    member = signup("sheet-member@newhere.io")
    sub = member.post("/billing/create-subscription-checkout", {"plan": "monthly"}).json()
    member.post("/dev/stripe/complete", {"kind": "subscription", "id": sub["subscription_id"]})
    member.patch(
        "/profile",
        {
            "city_slug": "montpellier",
            "display_name": "Camille Martin",
            "preferred_category_slugs": ["concert"],
        },
    )
    member.post(f"/occurrences/{occ_id}/register", {"match_opt_in": True})
    member_id = member.get("/me").json()["id"]

    sheet = actor(admin).get(f"/admin/users/{member_id}")
    assert sheet.status_code == 200, sheet.text
    data = sheet.json()

    assert data["display_name"] == "Camille Martin"
    assert data["status"] == "active"
    assert data["preferred_categories"] == ["concert"]
    assert [s["plan"] for s in data["subscriptions"]] == ["monthly"]
    assert data["subscriptions"][0]["status"] == "active"
    assert len(data["registrations"]) == 1
    assert data["registrations"][0]["event_title"] == "Balade urbaine"
    assert data["registrations"][0]["is_matchable"] is True
    assert data["reports_against"] == 0
    assert data["matches"] == []


def test_story_admin_finds_a_member_by_name_not_only_by_email(
    db, actor, make_city, make_user, grant_role
):
    """En tant qu'admin, je retrouve un membre en tapant son prénom ou son nom, pas seulement
    son email — après un événement je connais un nom, pas une adresse (ADR-080)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("search-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    make_user("y.benali@example.com", city_id=city.id, display_name="Yasmine Benali")
    make_user("leo@example.com", city_id=city.id, display_name="Léo Dupont")

    by_first = actor(admin).get("/admin/users?q=Yasmine").json()
    assert [m["display_name"] for m in by_first] == ["Yasmine Benali"]

    by_last = actor(admin).get("/admin/users?q=Dupont").json()
    assert [m["display_name"] for m in by_last] == ["Léo Dupont"]

    by_email = actor(admin).get("/admin/users?q=benali").json()
    assert [m["display_name"] for m in by_email] == ["Yasmine Benali"]


def test_story_suspended_member_stays_visible_in_the_back_office(
    db, actor, make_city, make_user, grant_role
):
    """Un compte suspendu reste listé dans le back-office avec son statut : le masquer, c'est
    perdre la trace de la décision et ne jamais pouvoir le réactiver (ADR-079/080)."""
    seed_categories(db)
    city = make_city()
    admin = make_user("visible-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")
    member = make_user("naughty@example.com", city_id=city.id, display_name="Tom Suspect")

    actor(admin).post(f"/admin/users/{member.id}/suspension", {"suspended": True})

    rows = actor(admin).get("/admin/users?q=Tom").json()
    assert len(rows) == 1
    assert rows[0]["status"] == "suspended"


def test_story_admin_deletes_a_member_which_anonymizes_rather_than_erases(
    db, actor, make_city, make_user, grant_role, signup
):
    """En tant qu'admin, je supprime un compte à la demande de son titulaire : il est anonymisé
    immédiatement (ADR-015), disparaît de la liste, et je ne peux pas supprimer le mien ici."""
    seed_categories(db)
    city = make_city()
    admin = make_user("del-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    member = signup("del-member@newhere.io")
    member.patch("/profile", {"city_slug": "montpellier", "display_name": "Parti Ailleurs"})
    member_id = member.get("/me").json()["id"]

    gone = actor(admin).delete(f"/admin/users/{member_id}")
    assert gone.status_code == 200 and gone.json()["status"] == "anonymized"

    assert actor(admin).get("/admin/users?q=Parti").json() == []
    assert member.get("/me").status_code == 401

    mine = actor(admin).delete(f"/admin/users/{admin.id}")
    assert mine.status_code == 403
