from dataclasses import replace

import pytest

from app import main
from app.events import Event, MemoryEventStore, hash_id
from app.metrics import compute_metrics


def _ev(type="dispute", payload=None, sid="a", **kw):
    return Event(session_id=sid, type=type, payload=payload or {}, **kw)


def test_metrics():
    m = compute_metrics([
        _ev("verdict", {"verdict": "language_gap"}), _ev("verdict", {"verdict": "concept_gap"}), _ev(),
        _ev("answer", {"stage": "en", "duration_ms": 100}), _ev("answer", {"stage": "en", "duration_ms": 300}),
        _ev("answer", {"stage": "retry", "correct": True, "duration_ms": 50}),
    ])
    assert (m["language_gap"], m["concept_gap"], m["language_share"], m["disputes"]) == (1, 1, 0.5, 1)
    assert m["median_duration_ms"] == {"en": 200, "retry": 50}


def test_delete_removes_only_that_session():
    s = MemoryEventStore()
    s.add(_ev(sid="a"))
    s.add(_ev(sid="b"))
    assert s.delete_session("a") == 1 and [e.session_id for e in s.list()] == ["b"]


@pytest.mark.parametrize("consent,kept", [(None, False), (False, False), (True, True)])
def test_answer_text_needs_consent(client, store, consent, kept):
    if consent is not None:
        store.add(_ev("consent", {"store_answers": consent}, sid=hash_id("a")))
    body = {"session_id": "a", "type": "answer", "payload": {"answer_text": "hi"}}
    assert client.post("/api/events", json=body).status_code == 204
    assert ("answer_text" in store.list()[-1].payload) is kept


@pytest.mark.parametrize("type", ["nonsense", "llm_usage"])
def test_rejects_event_type(client, type):
    assert client.post("/api/events", json={"session_id": "a", "type": type}).status_code == 422


def test_admin_routes(client, store, monkeypatch):
    assert client.get("/api/events.csv").status_code == 401
    assert client.get("/api/metrics").status_code == 401
    monkeypatch.setattr(main, "settings", replace(main.settings, admin_token="t"))
    store.add(_ev(first_name="=1+1", sid=hash_id("a")))
    r = client.get("/api/events.csv", headers={"X-Admin-Token": "t"})
    assert r.status_code == 200 and "'=1+1" in r.text
    assert client.delete("/api/events/a").json() == {"deleted": 1}


def test_session_id_is_stored_hashed_and_a_hash_cannot_delete(client, store):
    assert client.post("/api/events", json={"session_id": "s1", "type": "word", "payload": {"term": "mass"}}).status_code == 204
    saved = store.list()[0].session_id
    assert saved == hash_id("s1")
    assert client.delete(f"/api/events/{saved}").json() == {"deleted": 0}
    assert client.delete("/api/events/s1").json() == {"deleted": 1}


@pytest.mark.parametrize("payload", [{"passage": "text"}, {"term": "x" * 61}, {"style": {"a": "b"}}])
def test_actions_reject_text(client, store, payload):
    assert client.post("/api/events", json={"session_id": "a", "type": "ask", "payload": payload}).status_code == 422
