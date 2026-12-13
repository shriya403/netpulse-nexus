"""Tool authorization: capabilities are granted to graph NODES by code, never by text.

Flow: node -> ToolRunner.call(node, tool, args) -> allowlist check -> capability check ->
argument validation -> (apply only) approved-record check -> dispatch.
Everything (allowed and rejected) is written to the audit log with sanitized args.
"""
from __future__ import annotations

from ipaddress import ip_network
from typing import Any

from netpulse.twin.change import Change, apply_change
from netpulse.twin.models import Policy, Snapshot
from netpulse.twin.reach import check_flow
from netpulse.twin.verification import VerificationRecord, approve, create_record, snapshot_hash

from .pii import redact

CAPABILITIES = {                          # node -> tools it may call
    "retrieve": {"search_runbooks"},
    "diagnose": {"get_device_config", "check_flow"},
    "verify": {"check_flow", "propose_change"},
    "apply": {"apply_simulated_change"},
}
ALL_TOOLS = {t for ts in CAPABILITIES.values() for t in ts}


class ToolRejected(Exception):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class ToolRunner:
    def __init__(self, snapshot: Snapshot, policy: Policy, incident_id: str, retriever=None):
        self.snapshot, self.policy, self.incident_id, self.retriever = snapshot, policy, incident_id, retriever
        self.audit: list[dict] = []
        self.calls = 0

    def _log(self, node, tool, args, outcome):
        self.audit.append({"node": node, "tool": tool, "args": redact(str(args))[:200], "outcome": outcome})

    def call(self, node: str, tool: str, args: dict[str, Any]):
        try:
            if tool not in ALL_TOOLS:
                raise ToolRejected(f"unknown tool '{tool}'")
            if tool not in CAPABILITIES.get(node, set()):
                raise ToolRejected(f"node '{node}' has no capability for '{tool}'")
            result = self._dispatch(tool, args)
        except ToolRejected as e:
            self._log(node, tool, args, f"REJECTED: {e.reason}")
            raise
        self.calls += 1
        self._log(node, tool, args, "ok")
        return result

    def _dispatch(self, tool, args):
        ids = {d.id for d in self.snapshot.devices}
        if tool == "get_device_config":
            if args.get("device") not in ids:
                raise ToolRejected("device not in inventory")
            return self.snapshot.device(args["device"])
        if tool == "check_flow":
            f = args.get("flow")
            if f is None or f.src_device not in ids or f.dst_device not in ids:
                raise ToolRejected("invalid flow")
            return check_flow(self.snapshot, f)
        if tool == "search_runbooks":
            q = args.get("query")
            if not isinstance(q, str) or not q.strip() or len(q) > 2000:
                raise ToolRejected("invalid query")
            return self.retriever.search(q) if self.retriever else []
        if tool == "propose_change":
            ch = args.get("change")
            if not isinstance(ch, Change):
                raise ToolRejected("invalid change object")
            if ch.rule is not None:
                for cidr in (ch.rule.src, ch.rule.dst):
                    ip_network(cidr)                       # re-validate CIDR
            return create_record(self.incident_id, self.snapshot, ch, self.policy)
        if tool == "apply_simulated_change":
            rec: VerificationRecord = args.get("record")
            cand: Snapshot = args.get("candidate")
            if rec is None or rec.approval.status != "approved":
                raise ToolRejected("no approved verification record")
            if snapshot_hash(cand) != rec.candidate_hash:
                raise ToolRejected("candidate does not match approved record")
            return cand                                    # SIMULATED application only
        raise ToolRejected("unhandled tool")
