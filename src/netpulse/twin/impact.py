"""Deterministic impact analysis (NOT statistical forecasting).

Single points of failure = articulation points of the undirected device graph
(Tarjan, O(V+E)). Blast radius = required flows that were allowed before a
hypothetical failure and are blocked after it.
"""
from __future__ import annotations

import networkx as nx

from .models import Flow, Snapshot
from .reach import build_graph, check_flow


def single_points_of_failure(snap: Snapshot) -> list[str]:
    return sorted(nx.articulation_points(build_graph(snap)))


def blast_radius(snap: Snapshot, flows: list[Flow], failed_devices=(), failed_links=()) -> list[str]:
    broken = []
    for f in flows:
        before = check_flow(snap, f).allowed
        after = check_flow(snap, f, failed_devices, failed_links).allowed
        if before and not after:
            broken.append(f.name)
    return broken
