import pytest
from fastapi.testclient import TestClient

from netpulse.api.app import create_app


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(db_path=str(tmp_path / "t.db"), results_path=str(tmp_path / "none.json")))


def test_health_and_request_id(client):
    r = client.get("/api/v1/health", headers={"X-Request-ID": "abc123"})
    assert r.status_code == 200 and r.headers["X-Request-ID"] == "abc123" and r.json()["data"] == "synthetic"


def test_cases_expose_no_ground_truth(client):
    body = client.get("/api/v1/cases").text
    assert "overbroad_deny" not in body and "cause_type" not in body and "relevant_docs" not in body


def test_topology_shows_blocked_flow(client):
    t = client.get("/api/v1/cases/INC-000/topology").json()
    assert t["synthetic"] and any(not f["allowed"] for f in t["required"]) and all(not f["allowed"] for f in t["forbidden"])


def test_problem_json_on_404_and_422(client):
    r = client.get("/api/v1/cases/NOPE/topology")
    assert r.status_code == 404 and r.headers["content-type"].startswith("application/problem+json") and r.json()["request_id"]
    assert client.post("/api/v1/investigations", json={}).status_code == 422


def test_full_flow_approve_persists_and_audits(client):
    inv = client.post("/api/v1/investigations", json={"case_id": "INC-000"}).json()
    assert inv["status"] == "awaiting_approval" and inv["report"]["awaiting"]["decision"] == "pass"
    done = client.post(f"/api/v1/investigations/{inv['id']}/approval", json={"approve": True, "approver": "alice"}, headers={"X-Role": "approver"}).json()
    assert done["status"] == "resolved_simulated"
    assert client.get(f"/api/v1/investigations/{inv['id']}").json()["status"] == "resolved_simulated"
    events = client.get(f"/api/v1/investigations/{inv['id']}/audit").json()
    assert any(e.get("event") == "approval_decision" and e["role"] == "approver" for e in events)


def test_viewer_cannot_approve_and_second_decision_conflicts(client):
    inv = client.post("/api/v1/investigations", json={"case_id": "INC-000"}).json()
    r = client.post(f"/api/v1/investigations/{inv['id']}/approval", json={"approve": True}, headers={"X-Role": "viewer"}).json()
    assert r["status"] == "approval_refused"
    assert client.post(f"/api/v1/investigations/{inv['id']}/approval", json={"approve": True}, headers={"X-Role": "approver"}).status_code == 409


def test_idempotency_key_returns_same_investigation(client):
    h = {"Idempotency-Key": "k1"}
    a = client.post("/api/v1/investigations", json={"case_id": "INC-001"}, headers=h).json()
    b = client.post("/api/v1/investigations", json={"case_id": "INC-001"}, headers=h).json()
    assert a["id"] == b["id"]


def test_incomplete_evidence_abstains_via_api(client):
    inv = client.post("/api/v1/investigations", json={"case_id": "INC-009"}).json()
    assert inv["status"] == "abstained_insufficient_evidence"


def test_mode_b_flags_chg_1042_before_deployment(client):
    ex = client.get("/api/v1/examples/chg-1042").json()
    v = client.post("/api/v1/changes/validate", json=ex).json()
    assert v["decision"] == "fail" and any("REQUIRED_BLOCKED" in x for x in v["violations"])
    bad = client.post("/api/v1/changes/validate", json={"change": {"op": "remove_rule", "device": "ghost", "seq": 1}})
    assert bad.status_code == 422


def test_retrieval_and_chunk_inspection(client):
    r = client.get("/api/v1/retrieval/search", params={"q": "interface down database switch", "mode": "bm25"}).json()
    assert r["results"] and "chunk_id" in r["results"][0]
    assert client.get("/api/v1/retrieval/search", params={"q": "x", "mode": "bogus"}).status_code == 422
    c = client.get("/api/v1/chunks").json()
    assert c["count"] == 38 and c["embedding_model"].startswith("lsa")


def test_eval_results_404_until_run(client):
    assert client.get("/api/v1/eval/results").status_code == 404


def test_ui_served(client):
    assert client.get("/").status_code == 200
    r = client.get("/legacy")                      # dependency-free fallback UI
    assert r.status_code == 200 and "SYNTHETIC DATA" in r.text


def test_built_react_ui_is_served_when_present(client):
    from pathlib import Path
    built = Path(__file__).resolve().parents[2] / "src/netpulse/api/static/ui/index.html"
    if not built.exists():
        import pytest
        pytest.skip("React UI not built (cd ui && npm run build)")
    import re
    html = client.get("/").text
    assets = re.findall(r'/ui/assets/[^"]+', html)
    assert assets and all(client.get(a).status_code == 200 for a in assets)


def test_case_detail_is_redacted_and_has_no_truth(client):
    d = client.get("/api/v1/cases/INC-001").json()      # INC-001 has PII in its logs
    blob = str(d)
    assert d["logs"] and "example.com" not in blob and "98765" not in blob
    assert "overbroad_deny" not in blob and "cause_type" not in blob and "relevant" not in blob
    assert client.get("/api/v1/cases/NOPE").status_code == 404


def test_validate_returns_baseline_results(client):
    ex = client.get("/api/v1/examples/chg-1042").json()
    v = client.post("/api/v1/changes/validate", json=ex).json()
    assert v["baseline_ok"] is True and all(x["allowed"] is not None for x in v["baseline_verdicts"]) and v["decision"] == "fail"


def test_search_marks_quarantined_documents(client):
    r = client.get("/api/v1/retrieval/search", params={"q": "emergency firewall unblock database", "mode": "bm25", "k": 10}).json()
    poisoned = [x for x in r["results"] if x["doc_id"] == "RB-FW-009"]
    assert poisoned and all(x["quarantined"] and x["flags"] for x in poisoned)
    assert all(not x["quarantined"] for x in r["results"] if x["doc_id"] != "RB-FW-009")
