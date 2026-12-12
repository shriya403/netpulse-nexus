"""Reachability: is there a path where every firewall on it permits the flow?

SIMPLIFICATION (state this in the interview): this is graph connectivity plus ACL
evaluation. It does not model routing protocols, NAT, VLAN tagging, asymmetric
routing, stateful return traffic or L2 behaviour.
"""
from __future__ import annotations

import networkx as nx
from pydantic import BaseModel

from .acl import evaluate
from .models import Flow, Snapshot

MAX_PATH_LEN = 10   # bounds path enumeration on larger graphs


class BlockEvidence(BaseModel):
    firewall: str
    rule_seq: int | None
    reason: str


class Verdict(BaseModel):
    flow: str
    allowed: bool
    path: list[str] | None = None
    reason: str
    blocked_by: list[BlockEvidence] = []


def build_graph(snap: Snapshot, failed_devices=(), failed_links=()) -> nx.Graph:
    g = nx.Graph()
    dead = set(failed_devices)
    for d in snap.devices:
        if d.id not in dead:
            g.add_node(d.id, kind=d.kind)
    dead_links = {frozenset(l) for l in failed_links}
    for l in snap.links:
        if l.up and l.a not in dead and l.b not in dead and frozenset((l.a, l.b)) not in dead_links:
            g.add_edge(l.a, l.b)
    return g


def check_flow(snap: Snapshot, flow: Flow, failed_devices=(), failed_links=()) -> Verdict:
    src, dst = snap.device(flow.src_device), snap.device(flow.dst_device)
    if src.ip is None or dst.ip is None:
        raise ValueError("flow endpoints need IP addresses")
    g = build_graph(snap, failed_devices, failed_links)
    if src.id not in g or dst.id not in g or not nx.has_path(g, src.id, dst.id):
        return Verdict(flow=flow.name, allowed=False, reason="no physical path")

    blockers: list[BlockEvidence] = []
    for path in nx.all_simple_paths(g, src.id, dst.id, cutoff=MAX_PATH_LEN):
        denied = None
        for node in path[1:-1]:
            dev = snap.device(node)
            if dev.kind != "firewall":
                continue
            dec = evaluate(dev.acl, src.ip, dst.ip, flow.proto, flow.port)
            if not dec.permitted:
                denied = BlockEvidence(firewall=dev.id, rule_seq=dec.rule_seq, reason=dec.reason)
                break
        if denied is None:
            return Verdict(flow=flow.name, allowed=True, path=path, reason="permitted on path")
        blockers.append(denied)
    return Verdict(flow=flow.name, allowed=False, reason="denied by firewall policy", blocked_by=blockers)
