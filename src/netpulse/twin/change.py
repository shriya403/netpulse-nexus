"""Candidate changes applied to a COPY of a snapshot (never mutates the original)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

from .models import AclRule, Snapshot


class ChangeError(ValueError):
    pass


class Change(BaseModel):
    op: Literal["add_rule", "remove_rule", "replace_rule", "set_link_state"]
    device: str
    rule: AclRule | None = None   # for add/replace
    seq: int | None = None        # for remove
    link: tuple[str, str] | None = None   # for set_link_state
    up: bool | None = None                # for set_link_state
    note: str = ""


def apply_change(snap: Snapshot, change: Change) -> Snapshot:
    new = snap.model_copy(deep=True)
    new.parent_version, new.version = snap.version, snap.version + 1
    new.note = change.note or f"{change.op} on {change.device}"
    if change.op == "set_link_state":
        if change.link is None or change.up is None:
            raise ChangeError("set_link_state needs link and up")
        for l in new.links:
            if {l.a, l.b} == set(change.link):
                l.up = change.up
                return new
        raise ChangeError(f"unknown link {change.link}")
    try:
        dev = new.device(change.device)
    except KeyError:
        raise ChangeError(f"unknown device {change.device}") from None
    if dev.kind != "firewall":
        raise ChangeError(f"{dev.id} is not a firewall")

    if change.op == "add_rule":
        if change.rule is None:
            raise ChangeError("add_rule needs a rule")
        if any(r.seq == change.rule.seq for r in dev.acl):
            raise ChangeError(f"seq {change.rule.seq} already exists")
        dev.acl.append(change.rule)
    elif change.op == "remove_rule":
        if not any(r.seq == change.seq for r in dev.acl):
            raise ChangeError(f"seq {change.seq} not found")
        dev.acl = [r for r in dev.acl if r.seq != change.seq]
    else:  # replace_rule
        if change.rule is None or not any(r.seq == change.rule.seq for r in dev.acl):
            raise ChangeError("replace_rule needs an existing seq")
        dev.acl = [change.rule if r.seq == change.rule.seq else r for r in dev.acl]
    return new


def diff_snapshots(a: Snapshot, b: Snapshot) -> list[str]:
    """Human-readable ACL differences (the 'before/after' view)."""
    out: list[str] = []
    for da in a.devices:
        if da.kind != "firewall":
            continue
        ra = {r.seq: r for r in da.acl}
        rb = {r.seq: r for r in b.device(da.id).acl}
        for seq in sorted(set(ra) | set(rb)):
            if seq not in rb:
                out.append(f"- {da.id} rule {seq}: {ra[seq].action} {ra[seq].src}->{ra[seq].dst} {ra[seq].proto}/{ra[seq].port}")
            elif seq not in ra:
                out.append(f"+ {da.id} rule {seq}: {rb[seq].action} {rb[seq].src}->{rb[seq].dst} {rb[seq].proto}/{rb[seq].port}")
            elif ra[seq] != rb[seq]:
                out.append(f"~ {da.id} rule {seq}: {ra[seq].action} {ra[seq].src}->{ra[seq].dst} {ra[seq].proto}/{ra[seq].port} => {rb[seq].action} {rb[seq].src}->{rb[seq].dst} {rb[seq].proto}/{rb[seq].port}")
    la = {frozenset((l.a, l.b)): l.up for l in a.links}
    for l in b.links:
        k = frozenset((l.a, l.b))
        if la.get(k) != l.up:
            out.append(f"~ link {l.a}-{l.b}: up={la.get(k)} => up={l.up}")
    return out
