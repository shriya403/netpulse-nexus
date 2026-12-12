from netpulse.twin.acl import evaluate
from netpulse.twin.models import AclRule


def test_first_match_wins_by_seq_not_list_order():
    acl = [AclRule(seq=20, action="permit", dst="10.0.0.0/24"),
           AclRule(seq=10, action="deny", dst="10.0.0.0/24")]
    d = evaluate(acl, "1.1.1.1", "10.0.0.5", "tcp", 80)
    assert not d.permitted and d.rule_seq == 10


def test_implicit_default_deny():
    d = evaluate([], "1.1.1.1", "10.0.0.5", "tcp", 80)
    assert not d.permitted and d.rule_seq is None


def test_port_and_proto_must_match():
    acl = [AclRule(seq=1, action="permit", proto="tcp", port=443)]
    assert evaluate(acl, "1.1.1.1", "2.2.2.2", "tcp", 443).permitted
    assert not evaluate(acl, "1.1.1.1", "2.2.2.2", "tcp", 80).permitted
    assert not evaluate(acl, "1.1.1.1", "2.2.2.2", "udp", 443).permitted
