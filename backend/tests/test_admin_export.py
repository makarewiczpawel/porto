import os

from tests.conftest import make_items


def test_export_is_hidden_without_key(client, registered):
    os.environ.pop("ADMIN_EXPORT_KEY", None)
    assert client.get("/api/admin/export/items").status_code == 404


def test_export_requires_the_key(client, registered, monkeypatch):
    monkeypatch.setenv("ADMIN_EXPORT_KEY", "sekret")
    assert client.get("/api/admin/export/items").status_code == 403
    assert client.get("/api/admin/export/items", headers={"x-admin-key": "zly"}).status_code == 403


def test_export_pages_rows_in_worker_format(client, db, registered, monkeypatch):
    monkeypatch.setenv("ADMIN_EXPORT_KEY", "sekret")
    make_items(db, count=3)
    headers = {"x-admin-key": "sekret"}
    first = client.get("/api/admin/export/items?limit=2", headers=headers).json()
    second = client.get("/api/admin/export/items?offset=2&limit=2", headers=headers).json()
    assert first["total"] == 3 and len(first["rows"]) == 2 and len(second["rows"]) == 1
    row = first["rows"][0]
    assert row["verified"] == 1 and row["created_at"].endswith("Z") and len(row["id"]) == 36
    settings = client.get("/api/admin/export/user_settings", headers=headers).json()["rows"][0]
    assert settings["enabled_modes"].startswith("[")
    assert client.get("/api/admin/export/nope", headers=headers).status_code == 404
