"""Version-aware and topology-aware filtering applied AFTER retrieval.

Version filter: drop chunks whose status is not 'current' (superseded runbooks).
Topology filter: keep chunks whose tags overlap the device kinds on paths between the
affected endpoints (plus 'general' policy docs). A runbook about DNS or BGP is dropped
when the affected path contains only hosts, switches, a firewall and a database.
"""
from __future__ import annotations

import networkx as nx

from netpulse.twin.models import Snapshot

from .chunking import Chunk

KIND_TAGS = {"host": {"host"}, "database": {"database"}, "switch": {"switch", "link"}, "firewall": {"firewall", "policy", "change"}, "router": {"router", "bgp"}}


def current_only(results):
    return [(c, s) for c, s in results if c.status == "current"]


def path_tags(snap: Snapshot, src: str, dst: str) -> set[str]:
    tags: set[str] = {"general"}
    for path in nx.all_simple_paths(nx.Graph(snap_edges(snap)), src, dst, cutoff=10):   # ignore link state:
        for node in path:                                                               # topology = design, not current health
            tags |= KIND_TAGS.get(snap.device(node).kind, set())
    return tags


def snap_edges(snap: Snapshot):
    return [(l.a, l.b) for l in snap.links]


def topology_filter(results, allowed_tags: set[str]):
    return [(c, s) for c, s in results if set(c.tags) & allowed_tags]
