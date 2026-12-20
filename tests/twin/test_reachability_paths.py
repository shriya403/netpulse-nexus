from netpulse.twin.models import AclRule, Device, Flow, Link, Policy, Snapshot
from netpulse.twin.policy import verify
from netpulse.twin.reach import check_flow


def test_long_forbidden_path_is_not_mistaken_for_blocked():
    nodes = [Device(id="src", kind="host", ip="10.0.0.1")]
    nodes += [Device(id=f"s{i}", kind="switch") for i in range(12)]
    nodes += [Device(id="dst", kind="database", ip="10.0.0.2")]
    snap = Snapshot(devices=nodes, links=[Link(a=a.id, b=b.id) for a, b in zip(nodes, nodes[1:])])
    flow = Flow(name="forbidden", src_device="src", dst_device="dst", port=5432)
    verdict = check_flow(snap, flow)
    assert verdict.allowed and len(verdict.path) == 14
    assert not verify(snap, Policy(forbidden=[flow])).ok


def test_bfs_finds_permitted_alternate_path():
    nodes = [Device(id="src", kind="host", ip="10.0.0.1"),
             Device(id="dst", kind="database", ip="10.0.0.2"),
             Device(id="blocked", kind="firewall"),
             Device(id="allowed", kind="firewall", acl=[AclRule(seq=1, action="permit")]),
             Device(id="sw", kind="switch")]
    snap = Snapshot(devices=nodes, links=[Link(a=a,b=b) for a,b in
                    [("src","blocked"),("blocked","dst"),("src","sw"),("sw","allowed"),("allowed","dst"),("sw","blocked")]])
    flow = Flow(name="alternate", src_device="src", dst_device="dst", port=5432)
    result = check_flow(snap, flow)
    assert result.allowed and result.path == ["src", "sw", "allowed", "dst"]
    assert not check_flow(snap, flow, failed_devices=["allowed"]).allowed
