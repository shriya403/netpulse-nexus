import pytest

from netpulse.twin import scenario as sc
from netpulse.twin.change import apply_change
from netpulse.twin.models import AclRule
from netpulse.twin.verification import (
    FailedVerificationError, NotPermittedError, StaleCandidateError, TamperedRecordError,
    approve, create_record, snapshot_hash)


@pytest.fixture
def broken():
    return apply_change(sc.baseline(), sc.BAD_CHANGE)


def test_hash_ignores_metadata_but_not_rules(broken):
    other = broken.model_copy(deep=True)
    other.version, other.note = 99, "renamed"
    assert snapshot_hash(other) == snapshot_hash(broken)
    other.device("fw-core").acl[0] = AclRule(seq=10, action="deny")
    assert snapshot_hash(other) != snapshot_hash(broken)


def test_safe_candidate_passes_and_can_be_approved(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_SAFE, sc.POLICY)
    assert rec.decision == "pass" and rec.approval.status == "pending"
    done = approve(rec, cand, sc.POLICY, "alice", "approver")
    assert done.approval.status == "approved" and "approved by alice" in done.audit[-1]


def test_unsafe_candidate_fails_and_cannot_be_approved(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_UNSAFE, sc.POLICY)
    assert rec.decision == "fail"
    with pytest.raises(FailedVerificationError):
        approve(rec, cand, sc.POLICY, "alice", "approver")


def test_modified_candidate_is_stale(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_SAFE, sc.POLICY)
    tampered = cand.model_copy(deep=True)
    tampered.device("fw-core").acl.append(AclRule(seq=2, action="permit", dst="10.1.3.0/24"))
    with pytest.raises(StaleCandidateError):
        approve(rec, tampered, sc.POLICY, "alice", "approver")


def test_wrong_role_rejected(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_SAFE, sc.POLICY)
    with pytest.raises(NotPermittedError):
        approve(rec, cand, sc.POLICY, "bob", "viewer")


def test_tampered_record_rejected(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_SAFE, sc.POLICY)
    forged = rec.model_copy(update={"incident_id": "INC-FORGED"})
    with pytest.raises(TamperedRecordError):
        approve(forged, cand, sc.POLICY, "alice", "approver")


def test_forged_pass_on_failed_unsafe_record_is_caught(broken):
    rec, cand = create_record("INC-1", broken, sc.FIX_UNSAFE, sc.POLICY)
    forged = rec.model_copy(update={"decision": "pass"})   # attacker flips the decision
    with pytest.raises(TamperedRecordError):
        approve(forged, cand, sc.POLICY, "alice", "approver")


def test_preventive_mode_detects_original_bad_change():
    rec, _ = create_record("CHG-1042", sc.baseline(), sc.BAD_CHANGE, sc.POLICY)   # Mode B
    assert rec.decision == "fail"
    assert any("REQUIRED_BLOCKED: app->db" in v for v in rec.report.violations)
