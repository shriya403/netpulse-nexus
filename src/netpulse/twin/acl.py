"""First-match ACL evaluation (like a classic firewall rule list).

Algorithm: sort rules by seq, return the first rule that matches the flow.
If nothing matches, the implicit default is DENY. Complexity O(n log n) for the
sort, O(n) per evaluation. Return traffic / connection state is NOT modelled.
"""
from __future__ import annotations

from dataclasses import dataclass
from ipaddress import ip_address, ip_network

from .models import AclRule


@dataclass(frozen=True)
class Decision:
    permitted: bool
    rule_seq: int | None      # None means the implicit default deny
    reason: str


def rule_matches(rule: AclRule, src_ip: str, dst_ip: str, proto: str, port: int | None) -> bool:
    if ip_address(src_ip) not in ip_network(rule.src):
        return False
    if ip_address(dst_ip) not in ip_network(rule.dst):
        return False
    if rule.proto != "any" and rule.proto != proto:
        return False
    if rule.port is not None and rule.port != port:
        return False
    return True


def evaluate(acl: list[AclRule], src_ip: str, dst_ip: str, proto: str, port: int | None) -> Decision:
    for rule in sorted(acl, key=lambda r: r.seq):
        if rule_matches(rule, src_ip, dst_ip, proto, port):
            return Decision(rule.action == "permit", rule.seq,
                            f"rule {rule.seq} {rule.action}" + (f" ({rule.comment})" if rule.comment else ""))
    return Decision(False, None, "implicit default deny")
