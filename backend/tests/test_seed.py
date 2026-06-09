from __future__ import annotations

from app.db.seed import seed_dev


def test_seed_dev_is_idempotent_and_complete(db, client):
    first = seed_dev(db)
    assert first["city"] is not None
    # Re-running must not duplicate rows.
    second = seed_dev(db)
    assert second["member"].id == first["member"].id
    assert second["partner"].id == first["partner"].id

    # The seeded admin can log in and is a super_admin.
    resp = client.post("/dev/login", json={"email": "admin@newhere.io"})
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    me = client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert "super_admin" in me.json()["roles"]

    # The seeded partner_admin carries the org role.
    resp = client.post("/dev/login", json={"email": "partner@newhere.io"})
    me = client.get("/me", headers={"Authorization": f"Bearer {resp.json()['access_token']}"})
    assert "partner_admin" in me.json()["roles"]
