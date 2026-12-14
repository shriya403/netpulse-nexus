import pytest

from netpulse.twin import scenario as sc
from netpulse.twin.access import AccessRequest, check_request
from netpulse.twin.change import apply_change
from netpulse.twin.models import AclRule, Flow, Policy
from netpulse.twin.verification import approve


def test_already_permitted():
    r = check_request(sc.baseline(), sc.POLICY, AccessRequest(src_device="app-01", dst_device="db-01", port=5432))
    assert r.decision == "already_permitted" and r.change is None


def test_default_deny_gets_least_privilege_permit_that_passes():
    # corp-pc -> app-01 on 8443 is not permitted today (only 443 is)
    snap = sc.baseline()
    r = check_request(snap, sc.POLICY, AccessRequest(src_device="corp-pc", dst_device="app-01", port=8443, reason="admin console"))
    assert r.decision == "pass" and r.violations == []
    rule = r.change.rule
    assert (rule.src, rule.dst, rule.port, rule.proto) == ("10.1.2.50/32", "10.1.1.10/32", 8443, "tcp")
    assert rule.seq == 40 and "admin console" in rule.comment
    cand = apply_change(snap, r.change)                              # the record can be approved for exactly this candidate
    assert approve(r.record, cand, sc.POLICY, "alice", "approver").approval.status == "approved"


def test_request_that_opens_forbidden_path_is_rejected():
    # corp -> db 5432 is FORBIDDEN by policy and blocked by rule 20 (explicit deny)
    r = check_request(sc.baseline(), sc.POLICY, AccessRequest(src_device="corp-pc", dst_device="db-01", port=5432))
    assert r.decision == "fail"
    assert any(v.startswith("FORBIDDEN_ALLOWED") for v in r.violations)
    assert r.change.rule.seq < 20                                    # must be placed before the blocking deny
    assert any("forbids" in n for n in r.notes)


def test_explicit_deny_with_no_free_sequence_needs_review():
    snap = sc.baseline()
    fw = snap.device("fw-core")
    fw.acl = [AclRule(seq=1, action="deny", dst="10.1.1.0/24", proto="tcp", port=9999)]
    r = check_request(snap, Policy(), AccessRequest(src_device="corp-pc", dst_device="app-01", port=9999))
    assert r.decision == "needs_review" and "No free sequence" in r.notes[0]


def test_no_physical_path_needs_review():
    snap = apply_change(sc.baseline(), sc.Change(op="set_link_state", device="sw-db", link=("sw-db", "db-01"), up=False))
    r = check_request(snap, sc.POLICY, AccessRequest(src_device="corp-pc", dst_device="db-01", port=22))
    assert r.decision == "needs_review" and "physical" in r.notes[0]


def test_preexisting_policy_violation_blocks_pass():
    broken = apply_change(sc.baseline(), sc.BAD_CHANGE)               # required app->db already broken
    r = check_request(broken, sc.POLICY, AccessRequest(src_device="corp-pc", dst_device="app-01", port=8443))
    assert r.decision == "fail" and any(v.startswith("REQUIRED_BLOCKED") for v in r.violations)
