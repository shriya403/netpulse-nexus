import pytest

from netpulse.twin.acl import evaluate
from netpulse.twin.importer import UnsupportedACLLine, parse_acl

SAMPLE = """
! app tier to database
access-list 101 permit tcp 10.1.1.0 0.0.0.255 host 10.1.3.10 eq 5432
access-list 101 remark corp users must not reach db
access-list 101 deny ip 10.1.2.0 0.0.0.255 10.1.3.0 0.0.0.255
access-list 101 permit tcp 10.1.2.0 0.0.0.255 10.1.1.0 0.0.0.255 eq https log
access-list 101 deny ip any any
"""


def test_parse_sample_and_semantics():
    rules = parse_acl(SAMPLE)
    assert [r.seq for r in rules] == [10, 20, 30, 40]
    assert (rules[0].src, rules[0].dst, rules[0].port) == ("10.1.1.0/24", "10.1.3.10/32", 5432)
    assert rules[1].proto == "any" and rules[1].action == "deny"
    assert rules[2].port == 443
    assert evaluate(rules, "10.1.1.10", "10.1.3.10", "tcp", 5432).permitted
    assert not evaluate(rules, "10.1.2.50", "10.1.3.10", "tcp", 5432).permitted


@pytest.mark.parametrize("line,why", [
    ("permit tcp any any range 1000 2000", "trailing"),
    ("permit tcp any eq 1024 any", "source-port"),
    ("permit tcp any any eq gopher", "unknown service"),
    ("permit tcp 10.0.0.0 0.0.255.0 any", "non-contiguous"),
    ("permit gre any any", "protocol"),
    ("allow tcp any any", "permit/deny"),
    ("permit icmp any any eq 5", "port requires"),
])
def test_unsupported_lines_are_refused_with_line_number(line, why):
    with pytest.raises(UnsupportedACLLine) as e:
        parse_acl("!c\n" + line)
    assert e.value.line_no == 2
