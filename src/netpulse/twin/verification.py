"""Evidence-to-Verification record: approval is bound to the EXACT candidate.

Idea: a human approves a *hash of the candidate configuration*, not a vague
"the fix". If the candidate changes after verification (or the record is
tampered with), approval fails closed.

Hash design: sha256 over canonical JSON of the snapshot's *content* (devices,
links, ACLs). Version/parent/note are excluded so metadata edits do not change
the hash, but any rule or topology change does.
"""
from __future__ import annotations

import hashlib
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict

from .change import Change, apply_change, diff_snapshots
from .models import Policy, Snapshot
from .policy import PolicyReport, verify

APPROVER_ROLES = {"approver"}          # minimal RBAC; real RBAC is future work
ASSUMPTIONS = [
    "Model is graph connectivity + ACL first-match only",
    "No routing protocols, NAT, VLAN tagging or stateful return traffic",
    "Synthetic data; simulated change only",
]


class VerificationError(Exception):
    """Base class; every subclass means 'refuse to approve' (fail closed)."""


class StaleCandidateError(VerificationError): ...
class TamperedRecordError(VerificationError): ...
class NotPermittedError(VerificationError): ...
class FailedVerificationError(VerificationError): ...


def _sha(obj) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(raw).hexdigest()


def snapshot_hash(snap: Snapshot) -> str:
    return _sha(snap.model_dump(exclude={"version", "parent_version", "note"}))


class Approval(BaseModel):
    model_config = ConfigDict(frozen=True)
    status: Literal["pending", "approved"] = "pending"
    approver: str | None = None


class VerificationRecord(BaseModel):
    model_config = ConfigDict(frozen=True)
    incident_id: str
    base_hash: str
    candidate_hash: str
    change: Change
    diff: tuple[str, ...]
    report: PolicyReport
    decision: Literal["pass", "fail"]
    assumptions: tuple[str, ...]
    record_id: str                      # hash of everything above (tamper check)
    approval: Approval = Approval()
    audit: tuple[str, ...] = ()


def _record_id(r_fields: dict) -> str:
    return _sha(r_fields)


def _core(rec: VerificationRecord) -> dict:
    return rec.model_dump(mode="json", exclude={"record_id", "approval", "audit"})


def create_record(incident_id: str, base: Snapshot, change: Change, policy: Policy) -> tuple[VerificationRecord, Snapshot]:
    """Simulate the change on a copy, verify policy, return (record, candidate)."""
    candidate = apply_change(base, change)
    report = verify(candidate, policy)
    rec = VerificationRecord(
        incident_id=incident_id, base_hash=snapshot_hash(base),
        candidate_hash=snapshot_hash(candidate), change=change,
        diff=tuple(diff_snapshots(base, candidate)), report=report,
        decision="pass" if report.ok else "fail",
        assumptions=tuple(ASSUMPTIONS), record_id="",
        audit=(f"created incident={incident_id} decision={'pass' if report.ok else 'fail'}",),
    )
    rec = rec.model_copy(update={"record_id": _record_id(_core(rec))})
    return rec, candidate


def approve(rec: VerificationRecord, candidate: Snapshot, policy: Policy, approver: str, role: str) -> VerificationRecord:
    """Approve only if: role allowed, record untampered, candidate unchanged, policy still passes."""
    if role not in APPROVER_ROLES:
        raise NotPermittedError(f"role '{role}' may not approve")
    if _record_id(_core(rec)) != rec.record_id:
        raise TamperedRecordError("record contents do not match record_id")
    if rec.decision != "pass":
        raise FailedVerificationError("record failed verification; cannot approve")
    if snapshot_hash(candidate) != rec.candidate_hash:
        raise StaleCandidateError("candidate changed since verification")
    if not verify(candidate, policy).ok:                       # re-check at approval time
        raise FailedVerificationError("policy re-check failed at approval time")
    return rec.model_copy(update={
        "approval": Approval(status="approved", approver=approver),
        "audit": rec.audit + (f"approved by {approver} ({role})",),
    })
