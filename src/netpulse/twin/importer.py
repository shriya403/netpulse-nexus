"""Import firewall rules from a SUBSET of Cisco IOS/ASA-style extended ACL text.

Supported:  [access-list <name>] permit|deny ip|tcp|udp|icmp <src> <dst> [eq <port>] [log]
            where <src>/<dst> is: any | host A.B.C.D | A.B.C.D <wildcard>   (wildcard must be contiguous)
            'remark' lines, blank lines and '!' comments are skipped.
Everything else (ranges, gt/lt, source ports, established, object-groups, named ACL blocks, NAT) raises
UnsupportedACLLine with the line number. We refuse instead of guessing: a wrong parse would mean a wrong verdict.
Rule order is preserved as seq 10, 20, 30 ... (first match wins, implicit default deny, as in the twin).
"""
from __future__ import annotations

from ipaddress import IPv4Address, IPv4Network

from .models import AclRule

SERVICES = {"www": 80, "http": 80, "https": 443, "ssh": 22, "telnet": 23, "smtp": 25, "domain": 53, "ntp": 123,
            "postgresql": 5432, "sqlnet": 1521}


class UnsupportedACLLine(ValueError):
    def __init__(self, line_no: int, line: str, why: str):
        super().__init__(f"line {line_no}: {why}: {line.strip()!r}")
        self.line_no = line_no


def _wildcard_to_net(addr: str, wildcard: str) -> str:
    w = int(IPv4Address(wildcard))
    mask = (~w) & 0xFFFFFFFF
    ones = bin(mask)[2:].zfill(32)
    if "01" in ones:                                     # not a contiguous prefix mask
        raise ValueError("non-contiguous wildcard mask")
    return str(IPv4Network(f"{addr}/{ones.count('1')}", strict=False))


def _parse_addr(tokens: list[str], i: int) -> tuple[str, int]:
    t = tokens[i]
    if t == "any":
        return "0.0.0.0/0", i + 1
    if t == "host":
        return str(IPv4Network(f"{tokens[i + 1]}/32")), i + 2
    return _wildcard_to_net(t, tokens[i + 1]), i + 2


def parse_acl(text: str, start: int = 10, step: int = 10) -> list[AclRule]:
    rules: list[AclRule] = []
    seq = start
    for n, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line or line.startswith("!") or line.split()[0].lower() == "remark":
            continue
        tok = line.lower().split()
        try:
            if tok[0] == "access-list":
                tok = tok[2:]
            if tok and tok[0] == "remark":
                continue
            if tok[0] not in ("permit", "deny"):
                raise UnsupportedACLLine(n, raw, "expected permit/deny")
            action, proto = tok[0], tok[1]
            if proto not in ("ip", "tcp", "udp", "icmp"):
                raise UnsupportedACLLine(n, raw, f"unsupported protocol '{proto}'")
            src, i = _parse_addr(tok, 2)
            if i < len(tok) and tok[i] in ("eq", "gt", "lt", "range", "neq"):
                raise UnsupportedACLLine(n, raw, "source-port matching is not supported")
            dst, i = _parse_addr(tok, i)
            port = None
            if i < len(tok) and tok[i] == "eq":
                p = tok[i + 1]
                port = SERVICES.get(p) if not p.isdigit() else int(p)
                if port is None:
                    raise UnsupportedACLLine(n, raw, f"unknown service name '{p}'")
                i += 2
            rest = [t for t in tok[i:] if t != "log"]
            if rest:
                raise UnsupportedACLLine(n, raw, f"unsupported trailing tokens {rest}")
            if port is not None and proto not in ("tcp", "udp"):
                raise UnsupportedACLLine(n, raw, "port requires tcp or udp")
            rules.append(AclRule(seq=seq, action=action, src=src, dst=dst, proto="any" if proto == "ip" else proto,
                                 port=port, comment=f"imported line {n}"))
            seq += step
        except UnsupportedACLLine:
            raise
        except (IndexError, ValueError) as e:
            raise UnsupportedACLLine(n, raw, f"cannot parse ({e})") from None
    return rules
