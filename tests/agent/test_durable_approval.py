"""Release regression: restart safety, concurrent decisions and transaction rollback."""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
import json
import os
import threading
import uuid

import pytest
from fastapi.testclient import TestClient

from netpulse.api.app import create_app
from netpulse.live import Settings

APPROVER = {"X-Role": "approver"}


@pytest.fixture(params=["sqlite", "postgres"])
def factory(request, tmp_path):
    path = str(tmp_path / "durable.db")
    settings = Settings()
    schema = None
    con = None
    if request.param == "postgres":
        url = os.getenv("NETPULSE_TEST_DATABASE_URL")
        if not url:
            pytest.skip("Set NETPULSE_TEST_DATABASE_URL for real PostgreSQL acceptance")
        import psycopg
        from psycopg import sql
        schema = "test_" + uuid.uuid4().hex
        con = psycopg.connect(url, autocommit=True)
        con.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
        settings = replace(settings, database_url=psycopg.conninfo.make_conninfo(url, options="-c search_path=" + schema))
    apps = []
    def make():
        app = create_app(db_path=path, settings=settings)
        apps.append(app)
        return TestClient(app)
    yield make
    for app in apps:
        app.state.store.db.close()
    if con:
        con.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
        con.close()


def start(client, headers=None):
    response = client.post("/api/v1/investigations", json={"case_id": "INC-000"}, headers=headers or {})
    assert response.status_code == 201
    assert response.json()["status"] == "awaiting_approval"
    return response.json()


def test_pending_investigation_survives_restart_without_reranking(factory, monkeypatch):
    first = factory()
    inv = start(first)
    def no_replay(*a, **kw):
        pytest.fail("Approval must not rerun model/retrieval")
    monkeypatch.setattr("netpulse.api.app.investigate", no_replay)
    second = factory()
    path = f"/api/v1/investigations/{inv['id']}/approval"
    done = second.post(path, json={"approve": True}, headers=APPROVER)
    assert done.status_code == 200
    report = done.json()["report"]
    assert report["status"] == "resolved_simulated"
    assert report["approval"]["post_change_policy_ok"] is True
    assert report["diff"] == inv["report"]["awaiting"]["diff"]
    assert second.app.state.store.pending_approval(inv["id"]) is None
    assert first.post(path, json={"approve": True}, headers=APPROVER).status_code == 409


def test_tampered_pending_record_fails_closed(factory):
    client = factory()
    inv = start(client)
    store = client.app.state.store
    envelope = store.pending_approval(inv["id"])
    envelope["record"]["base_hash"] = "altered"
    with store.lock, store._transaction():
        store._execute("UPDATE pending_approvals SET envelope=? WHERE inv_id=?", (json.dumps(envelope), inv["id"]))
    path = f"/api/v1/investigations/{inv['id']}/approval"
    assert factory().post(path, json={"approve": True}, headers=APPROVER).status_code == 409
    assert client.get(f"/api/v1/investigations/{inv['id']}").json()["status"] == "awaiting_approval"


def test_only_one_concurrent_investigation_approval_commits(factory):
    a, b = factory(), factory()
    inv = start(a)
    path = f"/api/v1/investigations/{inv['id']}/approval"
    gate = threading.Barrier(2)
    def decide(client):
        gate.wait(timeout=5)
        return client.post(path, json={"approve": True}, headers=APPROVER).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(decide, [a, b])) == [200, 409]
    events = a.get(f"/api/v1/investigations/{inv['id']}/audit").json()
    assert sum(e.get("event") == "approval_decision" for e in events) == 1


def create_request(client):
    example = client.get("/api/v1/examples/snapshot").json()
    sid = client.post("/api/v1/snapshots", json=example).json()["id"]
    rid = client.post(f"/api/v1/snapshots/{sid}/requests",
                      json={"src_device": "corp-pc", "dst_device": "app-01", "port": 8443}).json()["id"]
    return sid, rid


def test_concurrent_firewall_request_approval_creates_one_snapshot(factory):
    a, b = factory(), factory()
    sid, rid = create_request(a)
    path = f"/api/v1/requests/{rid}/approval"
    assert a.post(path, json={"approve": False}).status_code == 403
    gate = threading.Barrier(2)
    def decide(client):
        gate.wait(timeout=5)
        return client.post(path, json={"approve": True}, headers=APPROVER).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(decide, [a, b])) == [200, 409]
    rows = a.get("/api/v1/snapshots").json()
    assert len([s for s in rows if s["parent"] == sid]) == 1
    events = a.get(f"/api/v1/requests/{rid}/audit").json()
    assert sum(e.get("event") == "request_approved" for e in events) == 1


def test_failed_snapshot_insert_rolls_back_request_and_audit(factory):
    a = factory()
    sid, rid = create_request(a)
    store = a.app.state.store
    snap = store.get_snapshot(sid)
    # A duplicate ID forces the second write to fail after the status update.
    with pytest.raises(Exception):
        store.decide_request(rid, "approved", {"new_snapshot_id": sid}, {"event": "fake_approved"},
                             (sid, "duplicate", sid, snap["snapshot"], snap["policy"]))
    assert store.get_request(rid)["status"] == "pending"
    assert not any(e.get("event") == "fake_approved" for e in store.audit(rid))


def test_concurrent_idempotency_key_returns_one_record(factory):
    a, b = factory(), factory()
    gate = threading.Barrier(2)
    def run(client):
        gate.wait(timeout=5)
        return start(client, {"Idempotency-Key": "same-ticket"})["id"]
    with ThreadPoolExecutor(max_workers=2) as pool:
        x, y = list(pool.map(run, [a, b]))
    assert x == y
    events = a.get(f"/api/v1/investigations/{x}/audit").json()
    assert sum(e.get("event") == "investigation_created" for e in events) == 1
