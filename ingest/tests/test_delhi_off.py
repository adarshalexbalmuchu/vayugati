"""With Delhi switched off, nothing is scheduled, nothing touches the database, and only /health and the map assistant answer."""
from fastapi.testclient import TestClient

from app import config, main


def _off(monkeypatch):
    monkeypatch.setattr(config, "DELHI_ENABLED", False)
    monkeypatch.setattr(config, "require_env", lambda: None)

    def boom(*a, **k):
        raise AssertionError("Delhi is switched off: this must not be called")

    monkeypatch.setattr(main, "BackgroundScheduler", boom)
    monkeypatch.setattr(main, "cleanup_stuck_jobs", boom)
    monkeypatch.setattr(main, "compute_health", boom)


def test_it_starts_without_jobs_and_health_is_ok_without_the_database(monkeypatch):
    _off(monkeypatch)
    with TestClient(main.app) as client:
        body = client.get("/health").json()
    assert body["status"] == "ok" and body["delhi"] == "off"


def test_delhi_endpoints_answer_that_they_are_off(monkeypatch):
    _off(monkeypatch)
    with TestClient(main.app) as client:
        for method, path in (("post", "/run"), ("get", "/readings/latest"), ("get", "/transit/activity"), ("post", "/geoai/query")):
            res = getattr(client, method)(path)
            assert res.status_code == 503, path
            assert "switched off" in res.json()["detail"]


def test_the_map_assistant_is_still_reachable(monkeypatch):
    _off(monkeypatch)
    with TestClient(main.app) as client:
        # an empty body is refused by the assistant's own validation, not by the switch
        assert client.post("/jharkhand/ask", json={}).status_code == 422


def test_off_unless_asked_for(monkeypatch):
    import importlib
    import os

    monkeypatch.delenv("DELHI_ENABLED", raising=False)
    monkeypatch.setattr(os, "getenv", lambda k, d=None: d if k == "DELHI_ENABLED" else os.environ.get(k, d))
    fresh = importlib.util.spec_from_file_location("config_copy", config.__file__)
    module = importlib.util.module_from_spec(fresh)
    fresh.loader.exec_module(module)
    assert module.DELHI_ENABLED is False
