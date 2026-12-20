import json

import pytest
from fastapi.testclient import TestClient

from netpulse.api.app import create_app
from netpulse.live import Settings
from netpulse.security.auth import hash_password


def test_shared_demo_refuses_missing_real_services_or_auth():
    with pytest.raises(ValueError, match="Shared demo requires"):
        create_app(settings=Settings(shared_demo=True))
    with pytest.raises(ValueError, match="Shared demo requires"):
        create_app(settings=Settings(shared_demo=True, mode="live"))


def test_authenticated_viewer_cannot_spoof_role_or_reject(tmp_path):
    file = tmp_path / "accounts.json"
    file.write_text(json.dumps({
        "alice": {"role": "approver", "hash": hash_password("approver-test-only")},
        "bob": {"role": "viewer", "hash": hash_password("viewer-test-only")},
    }))
    client = TestClient(create_app(db_path=str(tmp_path / "test.db"), settings=Settings(auth_file=str(file))))
    assert client.get("/api/v1/cases").status_code == 401
    alice, bob = ("alice", "approver-test-only"), ("bob", "viewer-test-only")
    inv = client.post("/api/v1/investigations", json={"case_id": "INC-000"}, auth=alice).json()
    path = f"/api/v1/investigations/{inv['id']}/approval"
    assert client.post(path, json={"approve": False}, headers={"X-Role": "approver"}, auth=bob).status_code == 403
    assert client.post(path, json={"approve": True, "approver": "forged"},
                       headers={"X-Role": "approver"}, auth=bob).status_code == 403
    assert client.get(f"/api/v1/investigations/{inv['id']}", auth=alice).json()["status"] == "awaiting_approval"
    done = client.post(path, json={"approve": True, "approver": "forged"},
                       headers={"X-Role": "approver"}, auth=alice).json()
    assert done["report"]["approval"]["approver"] == "alice"
