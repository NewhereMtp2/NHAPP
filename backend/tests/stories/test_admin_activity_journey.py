"""User story — the admin activity feed surfaces the key system events (ADR-068)."""

from __future__ import annotations

import pytest

from app.models.job_log import JobLog

pytestmark = pytest.mark.story


def test_story_admin_sees_activity_feed(
    client, db, make_user, grant_role, auth_headers, published_occurrence
):
    """Admin : je consulte le flux d'activité « grosses mailles » et j'y vois les événements clés —
    abonnement, inscription gratuite, scraping terminé — triés du plus récent, RBAC respecté."""
    occ = published_occurrence  # free published event (admin-created) in the active city
    admin = make_user("activity-admin@newhere.io")
    grant_role(admin, "super_admin")
    # Member in the event's city (register asserts visibility), active subscription by default.
    member = make_user("activity-member@newhere.io", city_id=occ.city.id)

    # A free registration by the member.
    assert (
        client.post(f"/occurrences/{occ.id}/register", headers=auth_headers(member)).status_code
        < 400
    )
    # A finished scrape run (job_logs, written by the ingestion runner in real life).
    db.add(
        JobLog(
            job_type="scrape",
            job_id="run-1",
            status="finished",
            message="Source de test",
            meta={"source_name": "Source de test", "candidates": 3},
        )
    )
    db.flush()

    feed = client.get("/admin/activity", headers=auth_headers(admin)).json()
    types = {i["type"] for i in feed}
    assert "subscription_started" in types
    assert "free_registration" in types
    assert "scrape_finished" in types
    assert all(i["summary"] for i in feed)

    # Newest first.
    ats = [i["at"] for i in feed]
    assert ats == sorted(ats, reverse=True)

    # Type filter narrows the feed.
    only = client.get(
        "/admin/activity?types=scrape_finished", headers=auth_headers(admin)
    ).json()
    assert only and {i["type"] for i in only} == {"scrape_finished"}

    # RBAC: a plain member cannot read the feed.
    assert client.get("/admin/activity", headers=auth_headers(member)).status_code == 403
