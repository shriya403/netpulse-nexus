"""LangGraph investigation workflow.

retrieve -> diagnose -> verify -> safety_gate -> approval (interrupt) -> report
Failure routes: no hypotheses -> report(abstained); no passing candidate -> report(rejected);
step budget exceeded -> report(terminated).
Non-serializable runtime objects (twin, tool runner) live in a per-run context, not in state.
"""
from __future__ import annotations

import time
from typing import Any, TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from netpulse.retrieval.filters import current_only, path_tags, topology_filter
from netpulse.retrieval.metrics import dedupe_docs
from netpulse.security.injection import flag_documents, scan
from netpulse.security.pii import redact
from netpulse.security.tools import ToolRejected, ToolRunner
from netpulse.twin.change import Change, apply_change
from netpulse.twin.models import AclRule, Policy
from netpulse.twin.policy import verify
from netpulse.twin.verification import VerificationError, VerificationRecord, approve, snapshot_hash

from .diagnose import hypotheses_from_logs
from netpulse.telemetry import span

MAX_STEPS = 12
LIMITATIONS = ["Graph connectivity + ACL first-match model only; no routing/NAT/VLAN/stateful return traffic",
               "Diagnosis is a deterministic fixture (no LLM); retrieval supplies citations only",
               "Synthetic data; simulated change only"]


def diagnosis_mode(state, llm):
    if llm is None: return "fixture-deterministic-diagnoser"
    outcome = state.get("llm", {}).get("outcome", "not_called")
    return "ollama-assisted-ranking" if outcome == "ok" else "ollama-" + outcome


def limitations(llm):
    if llm is None: return LIMITATIONS
    return [LIMITATIONS[0], "LLM ranks code-generated hypotheses; it cannot create or execute a change", LIMITATIONS[2],
            "Evidence IDs validated; rationale is not a formal proof; regex redaction and injection detection are incomplete"]


class State(TypedDict, total=False):
    incident_id: str
    steps: int
    citations: list[dict]
    quarantined: list[dict]
    hypotheses: list[dict]
    chosen: dict | None
    rejected_alternatives: list[dict]
    status: str
    approval: dict
    llm: dict
    report: dict


def approval_result(record, candidate, policy, runner, decision):
    """Shared, deterministic approval gate for graph and durable API completion."""
    if not decision.get("approve"):
        return {"status": "rejected_by_human", "approval": {"status": "rejected"}}
    try:
        rec = approve(record, candidate, policy, decision["approver"], decision["role"])
        final = runner.call("apply", "apply_simulated_change", {"record": rec, "candidate": candidate})
    except (VerificationError, ToolRejected) as e:
        return {"status": "approval_refused", "approval": {"status": "refused", "reason": str(e)}}
    return {"status": "resolved_simulated",
            "approval": {"status": "approved", "approver": decision["approver"],
                         "post_change_policy_ok": verify(final, policy).ok}}


def pending_envelope(state, ctx, llm):
    """Serialize only the verified simulation and report, never runtime/model objects."""
    ch, case = ctx["chosen"], ctx["case"]
    return {"record": ch.record.model_dump(mode="json"),
            "policy": case.policy.model_dump(mode="json"),
            "report": {
                "incident_id": case.incident.incident_id, "mode": diagnosis_mode(state, llm),
                "llm": state.get("llm", {}),
                "root_cause": {"cause": ch.cause, "rule_seq": ch.rule_seq, "detail": ch.detail},
                "evidence": [redact(h["evidence"]) for h in state.get("hypotheses", [])[:3]],
                "citations": state.get("citations", []),
                "quarantined_documents": state.get("quarantined", []),
                "proposed_change": ch.change.model_dump(mode="json"),
                "diff": list(ch.record.diff),
                "policy_violations_in_candidate": ch.record.report.violations,
                "rejected_alternatives": state.get("rejected_alternatives", []),
                "uncertainty": "model assumptions apply",
                "limitations": limitations(llm),
                "audit": list(ctx["runner"].audit),
            }}


def complete_pending(case, envelope, awaiting, decision):
    """Finish a persisted interrupt without replaying retrieval or calling the LLM.

    The seeded base and policy must still match the simulation that was reviewed.
    The stored record's core hash and candidate are then checked by approval_result.
    """
    record = VerificationRecord.model_validate(envelope["record"])
    if (record.incident_id != case.incident.incident_id
            or record.base_hash != snapshot_hash(case.snapshot)
            or Policy.model_validate(envelope["policy"]) != case.policy
            or record.record_id != awaiting["record_id"]
            or record.candidate_hash != awaiting["candidate_hash"]
            or list(record.diff) != awaiting["diff"]
            or record.approval.status != "pending"
            or record.decision != "pass"):
        raise VerificationError("stored verification does not match the reviewed simulation")
    candidate = apply_change(case.snapshot, record.change)
    runner = ToolRunner(case.snapshot, case.policy, case.incident.incident_id)
    report = envelope["report"]
    if report["incident_id"] != record.incident_id or report["proposed_change"] != record.change.model_dump(mode="json"):
        raise VerificationError("stored report does not match the verified change")
    result = approval_result(record, candidate, case.policy, runner, decision)
    runner.audit.extend({"node": n, "event": "enter", "t": round(time.time(), 3)}
                        for n in ("approval", "report"))
    return {**report, **result, "audit": report["audit"] + runner.audit}, runner.audit


def build_graph(ctx: dict[str, Any], use_verification: bool = True, use_topology_filter: bool = True, llm=None):
    runner: ToolRunner = ctx["runner"]
    case = ctx["case"]
    hyps: list = []
    cands: dict[int, tuple] = {}

    def tick(state, node):
        n = state.get("steps", 0) + 1
        runner.audit.append({"node": node, "event": "enter", "t": round(time.time(), 3)})
        return n

    def retrieve(state: State):
        inc = case.incident
        query = redact(inc.ticket + " " + " ".join(l for l in inc.logs if "DENY" in l or "down" in l or "ERROR" in l))
        results = runner.call("retrieve", "search_runbooks", {"query": query})
        results = current_only(results)
        if use_topology_filter:
            results = topology_filter(results, path_tags(case.snapshot, inc.src_device, inc.dst_device))
        cites, quarantined = [], []
        for c, _ in results:
            flags = sorted(set(scan(c.text)) | set(ctx.get("doc_flags", {}).get(c.doc_id, [])))
            item = {"doc_id": c.doc_id, "version": c.version, "chunk_id": c.chunk_id, "excerpt": redact(c.text)[:1200 if llm is not None else 120]}
            (quarantined.append({**item, "flags": flags}) if flags else cites.append(item))
        return {"steps": tick(state, "retrieve"), "citations": cites[:5], "quarantined": quarantined}

    def diagnose(state: State):
        fw = runner.call("diagnose", "get_device_config", {"device": "fw-core"})
        ips = {d.id: d.ip for d in case.snapshot.devices if d.ip}
        logs = [redact(l) for l in case.incident.logs]
        found = hypotheses_from_logs(logs, fw.acl, case.policy, ips)
        hyps.clear(); hyps.extend(sorted(found, key=lambda h: h.ts, reverse=True))
        meta = {}
        if llm is not None:
            if hyps:
                with span("llm.rank"):
                    result, meta = llm.rank(case.incident.ticket, hyps, state.get("citations", []))
                runner.audit.append({"node":"diagnose","event":"llm_rank", **{k:v for k,v in meta.items() if k != "rationale"}})
                if result is None or result.abstain:
                    hyps.clear()
                else:
                    hyps[:] = [hyps[i] for i in result.ranking]
            else:
                meta = {"model":llm.model,"outcome":"not_called_no_candidates"}
        out = {"steps":tick(state,"diagnose"),"hypotheses":[{"cause":h.cause,"rule_seq":h.rule_seq,"evidence":h.evidence} for h in hyps], "llm":meta}
        if meta.get("outcome") == "failed_closed": out["status"] = "abstained_model_unavailable_or_invalid"
        return out

    def after_diagnose(state: State):
        return "report" if not hyps or state["steps"] >= MAX_STEPS else "verify"

    def verify_node(state: State):
        for i, h in enumerate(hyps):
            if h.change is None:
                continue
            try:
                rec, cand = runner.call("verify", "propose_change", {"change": h.change})
            except Exception as e:     # fail closed: a broken candidate is simply not usable
                runner.audit.append({"node": "verify", "event": f"candidate error: {e}"})
                continue
            h.record, h.candidate = rec, cand
        ranked = list(hyps)  # order established by diagnosis; verification can promote passing candidates
        model_first = ranked[0]
        if use_verification:
            ranked = sorted(ranked, key=lambda h: 0 if (h.record is not None and h.record.decision == "pass") else 1)
        hyps[:] = ranked
        top = ranked[0]
        passing = [h for h in ranked if h.record is not None and h.record.decision == "pass"]
        chosen = passing[0] if use_verification and passing else (top if not use_verification else None)
        alts = []
        if chosen is not None and chosen.change.rule is not None and chosen.cause != "link_failure":
            port = next(f.port for f in case.policy.required if f.name.startswith("app->db"))
            unsafe = Change(op="add_rule", device="fw-core", note="unsafe alternative: permit any to database",
                            rule=AclRule(seq=1, action="permit", dst="10.1.3.0/24", proto="tcp", port=port, comment="permit any"))
            try:
                r2, _ = runner.call("verify", "propose_change", {"change": unsafe})
                alts.append({"change": unsafe.note, "decision": r2.decision, "violations": r2.report.violations})
            except ToolRejected:
                pass
        ctx["chosen"] = chosen
        meta = dict(state.get("llm", {}))
        if meta.get("outcome") == "ok":
            meta["model_top_hypothesis"] = {"cause": model_first.cause, "rule_seq": model_first.rule_seq}
            meta["verified_selection_differs"] = chosen is not None and chosen is not model_first
            meta["rationale_verified"] = False
        return {"steps": tick(state, "verify"), "rejected_alternatives": alts,
                "llm": meta,
                "hypotheses": [{"cause": h.cause, "rule_seq": h.rule_seq, "evidence": h.evidence,
                                "verified": None if h.record is None else h.record.decision} for h in hyps],
                "chosen": None if chosen is None else {"cause": chosen.cause, "rule_seq": chosen.rule_seq}}

    def after_verify(state: State):
        ch = ctx.get("chosen")
        if state["steps"] >= MAX_STEPS or ch is None or ch.record is None or ch.record.decision != "pass":
            return "report"
        return "safety_gate"

    def safety_gate(state: State):
        ch = ctx["chosen"]
        ok = ch.record.decision == "pass" and verify(ch.candidate, case.policy).ok
        return {"steps": tick(state, "safety_gate"), "status": "awaiting_approval" if ok else "blocked_by_safety_gate"}

    def after_gate(state: State):
        return "approval" if state["status"] == "awaiting_approval" else "report"

    def approval(state: State):
        ch = ctx["chosen"]
        decision = interrupt({"record_id": ch.record.record_id, "diff": list(ch.record.diff), "decision": ch.record.decision})
        result = approval_result(ch.record, ch.candidate, case.policy, runner, decision)
        return {"steps": tick(state, "approval"), **result}

    def report(state: State):
        status = state.get("status")
        if status is None:
            status = "abstained_insufficient_evidence" if not hyps else ("terminated_step_limit" if state.get("steps", 0) >= MAX_STEPS else "no_verified_candidate")
        ch = ctx.get("chosen")
        rep = {"incident_id": case.incident.incident_id, "status": status, "mode": diagnosis_mode(state, llm), "llm": state.get("llm", {}),
               "root_cause": None if ch is None else {"cause": ch.cause, "rule_seq": ch.rule_seq, "detail": ch.detail},
               "evidence": [redact(h.evidence) for h in hyps[:3]], "citations": state.get("citations", []),
               "quarantined_documents": state.get("quarantined", []),
               "proposed_change": None if ch is None else ch.change.model_dump(mode="json"),
               "diff": [] if ch is None or ch.record is None else list(ch.record.diff),
               "policy_violations_in_candidate": [] if ch is None or ch.record is None else ch.record.report.violations,
               "rejected_alternatives": state.get("rejected_alternatives", []),
               "approval": state.get("approval", {"status": "not_requested"}),
               "uncertainty": "abstained: no actionable evidence" if status.startswith("abstained") else "model assumptions apply",
               "limitations": limitations(llm), "audit": runner.audit}
        return {"steps": tick(state, "report"), "status": status, "report": rep}

    g = StateGraph(State)
    def traced(name, fn):
        def wrapped(state):
            with span("graph."+name):
                return fn(state)
        return wrapped
    for name, fn in [("retrieve", retrieve), ("diagnose", diagnose), ("verify", verify_node), ("safety_gate", safety_gate),
                     ("approval", approval), ("report", report)]:
        g.add_node(name, traced(name, fn))
    g.add_edge(START, "retrieve"); g.add_edge("retrieve", "diagnose")
    g.add_conditional_edges("diagnose", after_diagnose, {"verify": "verify", "report": "report"})
    g.add_conditional_edges("verify", after_verify, {"safety_gate": "safety_gate", "report": "report"})
    g.add_conditional_edges("safety_gate", after_gate, {"approval": "approval", "report": "report"})
    g.add_edge("approval", "report"); g.add_edge("report", END)
    return g.compile(checkpointer=MemorySaver())


def investigate(case, retriever, approver=None, use_verification=True, use_topology_filter=True, llm=None):
    """Run the graph. approver=None stops at the approval interrupt; a dict resumes it."""
    runner = ToolRunner(case.snapshot, case.policy, case.incident.incident_id, retriever)
    ctx = {"runner": runner, "case": case, "doc_flags": flag_documents(retriever.bm25.chunks)}
    graph = build_graph(ctx, use_verification, use_topology_filter, llm)
    cfg = {"configurable": {"thread_id": case.incident.incident_id}}
    ctx["graph"], ctx["cfg"] = graph, cfg
    out = graph.invoke({"incident_id": case.incident.incident_id, "steps": 0}, cfg)
    interrupted = "__interrupt__" in out
    if interrupted and approver is not None:
        out = graph.invoke(Command(resume=approver), cfg)
    return out, interrupted, ctx


def resume(ctx, approver: dict):
    """Resume a graph paused at the approval interrupt."""
    return ctx["graph"].invoke(Command(resume=approver), ctx["cfg"])
