"""Synthetic signature scenario: a firewall change cuts app -> database access.

Subnets: app 10.1.1.0/24, corp 10.1.2.0/24, db 10.1.3.0/24. SYNTHETIC DATA ONLY.
"""
from __future__ import annotations

from .change import Change
from .models import AclRule, Device, Flow, Link, Policy, Snapshot


def baseline() -> Snapshot:
    fw_acl = [
        AclRule(seq=10, action="permit", src="10.1.1.0/24", dst="10.1.3.0/24", proto="tcp", port=5432, comment="app to db"),
        AclRule(seq=20, action="deny", src="10.1.2.0/24", dst="10.1.3.0/24", comment="corp must not reach db"),
        AclRule(seq=30, action="permit", src="10.1.2.0/24", dst="10.1.1.0/24", proto="tcp", port=443, comment="corp to app https"),
    ]
    devices = [
        Device(id="app-01", kind="host", ip="10.1.1.10", zone="app"),
        Device(id="corp-pc", kind="host", ip="10.1.2.50", zone="corp"),
        Device(id="db-01", kind="database", ip="10.1.3.10", zone="db"),
        Device(id="sw-app", kind="switch"), Device(id="sw-corp", kind="switch"), Device(id="sw-db", kind="switch"),
        Device(id="fw-core", kind="firewall", acl=fw_acl),
    ]
    links = [Link(a="app-01", b="sw-app"), Link(a="sw-app", b="fw-core"),
             Link(a="corp-pc", b="sw-corp"), Link(a="sw-corp", b="fw-core"),
             Link(a="fw-core", b="sw-db"), Link(a="sw-db", b="db-01")]
    return Snapshot(version=1, note="baseline", devices=devices, links=links)


POLICY = Policy(
    required=[Flow(name="app->db:5432", src_device="app-01", dst_device="db-01", port=5432),
              Flow(name="corp->app:443", src_device="corp-pc", dst_device="app-01", port=443)],
    forbidden=[Flow(name="corp->db:5432", src_device="corp-pc", dst_device="db-01", port=5432)],
)

# The faulty change (CHG-1042): too-broad deny inserted ahead of the app permit.
BAD_CHANGE = Change(op="add_rule", device="fw-core", note="CHG-1042 block db port",
                    rule=AclRule(seq=5, action="deny", dst="10.1.3.0/24", proto="tcp", port=5432, comment="CHG-1042 too broad"))

# Safe candidate: narrow the deny to corp only.
FIX_SAFE = Change(op="replace_rule", device="fw-core", note="narrow CHG-1042 deny to corp subnet",
                  rule=AclRule(seq=5, action="deny", src="10.1.2.0/24", dst="10.1.3.0/24", proto="tcp", port=5432, comment="corp only"))

# Unsafe alternative: restores app->db but opens db to everyone.
FIX_UNSAFE = Change(op="add_rule", device="fw-core", note="permit any to db (unsafe)",
                    rule=AclRule(seq=1, action="permit", dst="10.1.3.0/24", proto="tcp", port=5432, comment="permit any"))
