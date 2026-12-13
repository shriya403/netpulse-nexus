"""FIXTURE diagnoser: deterministic log parsing + config inspection. NO LLM is used.

It produces ranked hypotheses and a candidate change for each. An LLM-backed diagnoser
would implement the same interface (list[Hypothesis]) and be evaluated the same way.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from ipaddress import ip_address, ip_network

from netpulse.twin.change import Change
from netpulse.twin.models import AclRule, Policy

DENY_RX = re.compile(r"^(\S+) fw-core DENY (\w+) (\S+) -> (\S+):(\d+) rule=(\w+)")
LINK_RX = re.compile(r"^(\S+) (\S+) WARN interface \S+ \(to (\S+)\) changed state to down")


@dataclass
class Hypothesis:
    cause: str                       # overbroad_deny | missing_permit | wrong_port | link_failure
    rule_seq: int | None
    evidence: str                    # the (redacted) log line
    ts: str
    change: Change | None = None
    detail: str = ""
    record: object = None            # filled by verify node
    candidate: object = None


def _subnet(ip: str) -> str:
    return str(ip_network(f"{ip}/24", strict=False))


def hypotheses_from_logs(logs: list[str], fw_acl: list[AclRule], policy: Policy, ips: dict[str, str]) -> list[Hypothesis]:
    out: list[Hypothesis] = []
    seen = set()
    forbidden_src = ips.get(policy.forbidden[0].src_device) if policy.forbidden else None
    for line in logs:
        m = DENY_RX.match(line)
        if m:
            ts, proto, src, dst, port, rule = m.group(1), m.group(2), m.group(3), m.group(4), int(m.group(5)), m.group(6)
            key = (src, dst, port, rule)
            if key in seen:
                continue
            seen.add(key)
            if rule.isdigit():
                seq = int(rule)
                r = next((x for x in fw_acl if x.seq == seq), None)
                if r and r.action == "deny" and forbidden_src:
                    fix = r.model_copy(update={"src": _subnet(forbidden_src)})
                    out.append(Hypothesis("overbroad_deny", seq, line, ts, Change(op="replace_rule", device="fw-core", rule=fix,
                               note=f"narrow deny rule {seq} to {fix.src}"), f"deny rule {seq} matches src {src}"))
            else:   # default deny: permit missing or has the wrong port
                near = next((x for x in fw_acl if x.action == "permit" and ip_address(src) in ip_network(x.src)
                             and ip_address(dst) in ip_network(x.dst) and x.port != port), None)
                if near:
                    out.append(Hypothesis("wrong_port", near.seq, line, ts, Change(op="replace_rule", device="fw-core",
                               rule=near.model_copy(update={"port": port}), note=f"permit rule {near.seq} port {near.port}->{port}"),
                               f"permit rule {near.seq} allows port {near.port}, traffic uses {port}"))
                else:
                    seq = max(1, min((x.seq for x in fw_acl), default=10) - 1)
                    new = AclRule(seq=seq, action="permit", src=_subnet(src), dst=f"{dst}/32", proto="tcp", port=port, comment="restore app->db")
                    out.append(Hypothesis("missing_permit", None, line, ts, Change(op="add_rule", device="fw-core", rule=new,
                               note=f"add least-privilege permit {new.src}->{new.dst}:{port}"), "no permit rule covers this flow"))
            continue
        m = LINK_RX.match(line)
        if m:
            ts, sw, dev = m.group(1), m.group(2), m.group(3)
            out.append(Hypothesis("link_failure", None, line, ts, Change(op="set_link_state", device=sw, link=(sw, dev), up=True,
                       note=f"restore link {sw}-{dev}"), f"interface on {sw} toward {dev} is down"))
    return out
