import pytest
from pydantic import ValidationError

from netpulse.twin.models import AclRule, Device, Link, Snapshot


def test_bad_cidr_rejected():
    with pytest.raises(ValidationError):
        AclRule(seq=1, action="permit", src="10.1.1.0/99")


def test_acl_only_on_firewall():
    with pytest.raises(ValidationError):
        Device(id="h", kind="host", acl=[AclRule(seq=1, action="deny")])


def test_link_to_unknown_device_rejected():
    with pytest.raises(ValidationError):
        Snapshot(devices=[Device(id="a", kind="host")], links=[Link(a="a", b="ghost")])
