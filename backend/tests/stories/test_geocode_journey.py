"""User stories — address autocomplete proxy (ADR-065, stub mode)."""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.story


def test_story_editor_autocompletes_an_address(
    client, db, make_city, make_user, grant_role, auth_headers
):
    """Admin : je tape un début d'adresse et l'API me propose des suggestions (proxy Photon ;
    stub déterministe hors-ligne)."""
    city = make_city()
    admin = make_user("geo-admin@newhere.io", city_id=city.id)
    grant_role(admin, "super_admin")

    res = client.get("/geocode", headers=auth_headers(admin), params={"q": "Place de la Comédie"})
    assert res.status_code == 200
    results = res.json()
    assert len(results) >= 1
    first = results[0]
    assert "Place de la Comédie" in first["label"]
    assert isinstance(first["lat"], float) and isinstance(first["lon"], float)

    # Une requête trop courte ne sollicite pas le fournisseur.
    short = client.get("/geocode", headers=auth_headers(admin), params={"q": "ab"})
    assert short.status_code == 200 and short.json() == []


def test_story_member_cannot_geocode(client, db, make_city, make_user, auth_headers):
    """Un membre simple n'a pas accès à l'autocomplétion d'adresse (403)."""
    city = make_city()
    member = make_user("geo-member@newhere.io", city_id=city.id)
    denied = client.get("/geocode", headers=auth_headers(member), params={"q": "Montpellier"})
    assert denied.status_code == 403
