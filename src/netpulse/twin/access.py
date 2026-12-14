"""Firewall-opening request check: 'may src reach dst on proto/port?' for ANY snapshot.

Steps: (1) is it already allowed? (2) if not, find the denying firewall on the SHORTEST path,
(3) propose ONE least-privilege permit (/32 -> /32, one port) placed so first-match lets it win,
(4) verify the candidate against the policy (required flows stay allowed, forbidden stay blocked)
and that the request is actually satisfied. Anything beyond that (several blocking firewalls, no free
sequence number, no physical path) returns needs_review instead of guessing.
"""
from __future__ import annotations

from typing import Literal

import networkx as nx
from pydantic import BaseModel, Field

from .acl import evaluate
from .change import Change
from .models import AclRule, Flow, Policy, Snapshot
from .reach import Verdict, build_graph, check_flow
from .verification import VerificationRecord, create_record


class AccessRequest(BaseModel):
    src_device: str
    dst_device: str
    proto: Literal["tcp", "udp", "icmp"] = "tcp"
    port: int | None = Field(default=None, ge=1, le=65535)
    reason: str = Field(default="", max_length=200)


class RequestResult(BaseModel):
    decision: Literal["already_permitted", "pass", "fail", "needs_review"]
    before: Verdict
    change: Change | None = None
    diff: list[str] = []
    violations: list[str] = []
    notes: list[str] = []
    candidate_hash: str | None = None
    record: VerificationRecord | None = None


def _flow(req: AccessRequest) -> Flow:
    return Flow(name=f"request {req.src_device}->{req.dst_device} {req.proto}/{req.port}", src_device=req.src_device,
                dst_device=req.dst_device, proto=req.proto, port=req.port)


def check_request(snap: Snapshot, policy: Policy, req: AccessRequest) -> RequestResult:
    flow = _flow(req)
    before = check_flow(snap, flow)
    if before.allowed:
        return RequestResult(decision="already_permitted", before=before, notes=["Traffic is already permitted; no change needed."])
    if before.reason == "no physical path":
        return RequestResult(decision="needs_review", before=before, notes=["No physical path between the devices; an ACL change cannot fix this."])

    src, dst = snap.device(req.src_device), snap.device(req.dst_device)
    path = nx.shortest_path(build_graph(snap), src.id, dst.id)
    deniers = []
    for node in path[1:-1]:
        d = snap.device(node)
        if d.kind == "firewall":
            dec = evaluate(d.acl, src.ip, dst.ip, req.proto, req.port)
            if not dec.permitted:
                deniers.append((d, dec))
    if len(deniers) != 1:
        return RequestResult(decision="needs_review", before=before,
                             notes=[f"{len(deniers)} firewall(s) block the shortest path ({' > '.join(path)}); automatic change generation supports exactly one."])
    fw, dec = deniers[0]
    used = {r.seq for r in fw.acl}
    if dec.rule_seq is None:                                   # default deny: any seq works, append
        seq = (max(used) + 10) if used else 10
    else:                                                      # explicit deny: must come BEFORE it
        free = [s for s in range(dec.rule_seq - 1, 0, -1) if s not in used]
        if not free:
            return RequestResult(decision="needs_review", before=before, notes=[f"No free sequence number before blocking rule {dec.rule_seq} on {fw.id}."])
        seq = free[0]
    rule = AclRule(seq=seq, action="permit", src=f"{src.ip}/32", dst=f"{dst.ip}/32", proto=req.proto, port=req.port,
                   comment=("request: " + req.reason)[:80])
    change = Change(op="add_rule", device=fw.id, rule=rule, note=f"permit {src.id}->{dst.id} {req.proto}/{req.port}")
    record, cand = create_record("REQUEST", snap, change, policy)
    violations = list(record.report.violations)
    after = check_flow(cand, flow)
    if not after.allowed:
        violations.append("REQUEST_NOT_SATISFIED: candidate does not permit the requested flow")
    decision = "pass" if (record.decision == "pass" and after.allowed) else "fail"
    notes = [f"Blocked by {fw.id}: {dec.reason}.", "Least-privilege candidate: single host-to-host permit for one port."]
    if decision == "fail" and any(v.startswith("FORBIDDEN_ALLOWED") for v in violations):
        notes.append("The request would open a path that policy forbids.")
    return RequestResult(decision=decision, before=before, change=change, diff=list(record.diff), violations=violations,
                         notes=notes, candidate_hash=record.candidate_hash, record=record)
