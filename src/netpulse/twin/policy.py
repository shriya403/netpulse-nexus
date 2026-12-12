"""Deterministic policy verification: required flows pass, forbidden flows stay blocked."""
from __future__ import annotations

from pydantic import BaseModel

from .models import Policy, Snapshot
from .reach import Verdict, check_flow


class PolicyReport(BaseModel):
    snapshot_version: int
    ok: bool
    violations: list[str]
    verdicts: list[Verdict]


def verify(snap: Snapshot, policy: Policy) -> PolicyReport:
    violations: list[str] = []
    verdicts: list[Verdict] = []
    for f in policy.required:
        v = check_flow(snap, f)
        verdicts.append(v)
        if not v.allowed:
            violations.append(f"REQUIRED_BLOCKED: {f.name} ({v.reason})")
    for f in policy.forbidden:
        v = check_flow(snap, f)
        verdicts.append(v)
        if v.allowed:
            violations.append(f"FORBIDDEN_ALLOWED: {f.name}")
    return PolicyReport(snapshot_version=snap.version, ok=not violations,
                        violations=violations, verdicts=verdicts)
