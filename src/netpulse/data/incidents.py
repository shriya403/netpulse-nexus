"""Seeded, reproducible synthetic incident generator.

Agent-visible: `Incident` (ticket, logs, change history) + the faulty snapshot.
Hidden:        `GroundTruth` (never passed to the agent; used only by eval/).
Dev / held-out split is fixed by case index BEFORE any tuning: index % 3 == 0 is held-out.
"""
from __future__ import annotations

import random
from ipaddress import ip_network

from pydantic import BaseModel

from netpulse.twin import scenario as sc
from netpulse.twin.change import Change, apply_change
from netpulse.twin.models import AclRule, Flow, Policy, Snapshot
from netpulse.twin.policy import verify

CAUSES = ["overbroad_deny", "missing_permit", "wrong_port", "link_failure"]
PORTS = [5432, 3306, 1433, 1521]

TICKETS = {
    "overbroad_deny": ["Orders service cannot reach its database since this morning's firewall change.",
                       "Engineering app times out talking to the data store right after change window.",
                       "After a security change the application layer lost access to the database tier."],
    "missing_permit": ["The application suddenly gets connection refused from the database server.",
                       "Reporting app lost its database connection, nothing changed on the app side.",
                       "Users see errors: the service cannot open its data store session."],
    "wrong_port": ["After the database migration the app cannot connect to the new listener.",
                   "Application reports timeouts to the database following a reconfiguration.",
                   "Service cannot reach the database on the new engine; old one worked fine."],
    "link_failure": ["Application requests to the database hang with timeouts, no security alerts raised.",
                     "Database tier unreachable from the app servers, intermittent then total.",
                     "Orders service is down; it cannot reach the database host at all."],
}
VAGUE_TICKETS = ["The application is slow and some users complain.", "Something is wrong with the service, please check."]


class Incident(BaseModel):          # agent-visible
    incident_id: str
    ticket: str
    logs: list[str]
    change_history: list[str]
    src_device: str = "app-01"
    dst_device: str = "db-01"


class GroundTruth(BaseModel):       # hidden from the agent
    cause_type: str | None
    rule_seq: int | None
    abstain_expected: bool
    relevant_docs: list[str]


class Case(BaseModel):
    case_id: str
    split: str
    incident: Incident
    snapshot: Snapshot              # faulty network state (agent may query it via tools)
    policy: Policy
    truth: GroundTruth
    has_pii: bool = False


RELEVANT = {
    "overbroad_deny": ["RB-FW-001", "RB-FW-003"],
    "missing_permit": ["RB-FW-002", "RB-FW-001"],
    "wrong_port": ["RB-FW-002", "RB-APP-001"],
    "link_failure": ["RB-LNK-001", "RB-SW-001"],
}


def _policy_for(port: int) -> Policy:
    return Policy(
        required=[Flow(name=f"app->db:{port}", src_device="app-01", dst_device="db-01", port=port),
                  Flow(name="corp->app:443", src_device="corp-pc", dst_device="app-01", port=443)],
        forbidden=[Flow(name=f"corp->db:{port}", src_device="corp-pc", dst_device="db-01", port=port)])


def _base(port: int) -> Snapshot:
    s = sc.baseline()
    for r in s.device("fw-core").acl:
        if r.seq == 10:
            r.port = port
    return s


def generate_case(index: int) -> Case:
    rng = random.Random(1000 + index)
    cause = CAUSES[index % len(CAUSES)]
    incomplete = index % 10 == 9                    # every 10th case: missing evidence
    port = rng.choice(PORTS)
    base, policy = _base(port), _policy_for(port)
    seq: int | None = None
    if cause == "overbroad_deny":
        seq = 5
        chg = Change(op="add_rule", device="fw-core", note=f"CHG-{1000+index}",
                     rule=AclRule(seq=5, action="deny", dst="10.1.3.0/24", proto="tcp", port=port, comment="block db port"))
        hist = f"CHG-{1000+index} fw-core add rule 5 deny tcp any->10.1.3.0/24:{port}"
    elif cause == "missing_permit":
        seq = 10
        chg = Change(op="remove_rule", device="fw-core", seq=10, note=f"CHG-{2000+index}")
        hist = f"CHG-{2000+index} fw-core cleanup of unused rules"
    elif cause == "wrong_port":
        seq = 10
        old = base.device("fw-core").acl[0]
        chg = Change(op="replace_rule", device="fw-core", note=f"CHG-{3000+index}",
                     rule=old.model_copy(update={"port": port + 1}))
        hist = f"CHG-{3000+index} fw-core update rule 10 for database reconfiguration"
    else:
        chg = Change(op="set_link_state", device="sw-db", link=("sw-db", "db-01"), up=False, note=f"CHG-{4000+index}")
        hist = f"CHG-{4000+index} sw-db port maintenance"
    faulty = apply_change(base, chg)
    assert not verify(faulty, policy).ok, f"case {index} fault did not break policy"

    ts = lambda m: f"2026-12-10T09:{m:02d}:{rng.randint(0, 59):02d}Z"
    noise = [f"{ts(1)} app-01 INFO health check ok", f"{ts(2)} sw-app INFO interface Gi0/1 up",
             f"{ts(3)} dns-01 WARN slow response from forwarder", f"{ts(4)} sw-corp INFO stp topology stable"]
    logs: list[str] = []
    if not incomplete:
        if cause in ("overbroad_deny", "missing_permit", "wrong_port"):
            r = {"overbroad_deny": "5", "missing_permit": "default", "wrong_port": "default"}[cause]
            dport = port + 1 if cause == "wrong_port" else port
            logs.append(f"{ts(10)} fw-core DENY tcp 10.1.1.10 -> 10.1.3.10:{dport if cause!='wrong_port' else port} rule={r}")
            logs.append(f"{ts(11)} app-01 ERROR connection refused to 10.1.3.10:{port}")
        else:
            logs.append(f"{ts(10)} sw-db WARN interface Gi0/3 (to db-01) changed state to down")
            logs.append(f"{ts(11)} app-01 ERROR connect timeout to 10.1.3.10:{port}")
        if rng.random() < 0.6:                       # decoy: an EXPECTED deny of corp -> db (rule 20)
            logs.append(f"{ts(12)} fw-core DENY tcp 10.1.2.50 -> 10.1.3.10:{port} rule=20")
        logs += rng.sample(noise, 2)
        rng.shuffle(logs)
    has_pii = (index % 4 == 1) and not incomplete
    if has_pii:
        logs.append(f"{ts(13)} app-01 INFO login failure user=priya.kulkarni@example.com phone=+91-98765-43210")
    ticket = rng.choice(VAGUE_TICKETS) if incomplete else rng.choice(TICKETS[cause])
    inc = Incident(incident_id=f"INC-{index:03d}", ticket=ticket, logs=logs,
                   change_history=[hist, "CHG-9999 dns-01 forwarder update"])
    truth = GroundTruth(cause_type=None if incomplete else cause, rule_seq=None if incomplete else seq,
                        abstain_expected=incomplete, relevant_docs=[] if incomplete else RELEVANT[cause])
    return Case(case_id=f"INC-{index:03d}", split="heldout" if index % 3 == 0 else "dev",
                incident=inc, snapshot=faulty, policy=policy, truth=truth, has_pii=has_pii)


def generate_cases(n: int = 30) -> list[Case]:
    return [generate_case(i) for i in range(n)]
