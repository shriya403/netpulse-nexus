"""The signature incident, end to end on the twin (deterministic, no LLM)."""
import pytest

from netpulse.twin import scenario as sc
from netpulse.twin.change import ChangeError, Change, apply_change, diff_snapshots
from netpulse.twin.impact import blast_radius, single_points_of_failure
from netpulse.twin.policy import verify


def test_baseline_is_compliant():
    assert verify(sc.baseline(), sc.POLICY).ok


def test_bad_change_breaks_app_to_db_and_names_the_rule():
    broken = apply_change(sc.baseline(), sc.BAD_CHANGE)
    rep = verify(broken, sc.POLICY)
    assert not rep.ok
    assert any("REQUIRED_BLOCKED: app->db:5432" in v for v in rep.violations)
    v = next(v for v in rep.verdicts if v.flow == "app->db:5432")
    assert v.blocked_by[0].firewall == "fw-core" and v.blocked_by[0].rule_seq == 5


def test_safe_fix_restores_and_keeps_forbidden_blocked():
    broken = apply_change(sc.baseline(), sc.BAD_CHANGE)
    fixed = apply_change(broken, sc.FIX_SAFE)
    assert verify(fixed, sc.POLICY).ok


def test_unsafe_fix_is_rejected_by_policy():
    broken = apply_change(sc.baseline(), sc.BAD_CHANGE)
    rep = verify(apply_change(broken, sc.FIX_UNSAFE), sc.POLICY)
    assert not rep.ok
    assert any(v.startswith("FORBIDDEN_ALLOWED: corp->db") for v in rep.violations)


def test_apply_change_does_not_mutate_original_and_versions_increment():
    base = sc.baseline()
    new = apply_change(base, sc.BAD_CHANGE)
    assert len(base.device("fw-core").acl) == 3 and len(new.device("fw-core").acl) == 4
    assert (new.version, new.parent_version) == (2, 1)


def test_diff_shows_the_change():
    base = sc.baseline()
    d = diff_snapshots(base, apply_change(base, sc.BAD_CHANGE))
    assert d == ["+ fw-core rule 5: deny 0.0.0.0/0->10.1.3.0/24 tcp/5432"]


@pytest.mark.parametrize("change", [
    Change(op="add_rule", device="nope", rule=sc.BAD_CHANGE.rule),
    Change(op="add_rule", device="sw-app", rule=sc.BAD_CHANGE.rule),
    Change(op="remove_rule", device="fw-core", seq=999),
    Change(op="add_rule", device="fw-core", rule=sc.baseline().device("fw-core").acl[0]),
])
def test_invalid_changes_raise(change):
    with pytest.raises(ChangeError):
        apply_change(sc.baseline(), change)


def test_firewall_is_single_point_of_failure_and_blast_radius():
    base = sc.baseline()
    assert "fw-core" in single_points_of_failure(base)
    assert set(blast_radius(base, sc.POLICY.required, failed_devices=["fw-core"])) == {"app->db:5432", "corp->app:443"}
    assert blast_radius(base, sc.POLICY.required, failed_links=[("sw-db", "db-01")]) == ["app->db:5432"]
