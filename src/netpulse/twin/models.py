"""Typed data model for the network virtual twin.

Everything here is plain validated data. No logic about *traffic* lives in this
file; see acl.py (rule matching) and reach.py (paths).
"""
from __future__ import annotations

from ipaddress import ip_address, ip_network
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Proto = Literal["tcp", "udp", "icmp", "any"]


class AclRule(BaseModel):
    seq: int = Field(ge=1)                      # lower seq is evaluated first
    action: Literal["permit", "deny"]
    src: str = "0.0.0.0/0"                      # CIDR
    dst: str = "0.0.0.0/0"                      # CIDR
    proto: Proto = "any"
    port: int | None = Field(default=None, ge=1, le=65535)  # destination port
    comment: str = ""

    @field_validator("src", "dst")
    @classmethod
    def _valid_cidr(cls, v: str) -> str:
        ip_network(v, strict=True)              # raises ValueError if malformed
        return v


class Device(BaseModel):
    id: str
    kind: Literal["router", "switch", "firewall", "host", "database"]
    ip: str | None = None
    zone: str | None = None
    acl: list[AclRule] = Field(default_factory=list)   # only meaningful for firewalls

    @field_validator("ip")
    @classmethod
    def _valid_ip(cls, v: str | None) -> str | None:
        if v is not None:
            ip_address(v)
        return v

    @model_validator(mode="after")
    def _acl_only_on_firewall(self) -> "Device":
        if self.acl and self.kind != "firewall":
            raise ValueError(f"{self.id}: only firewalls may carry an ACL")
        seqs = [r.seq for r in self.acl]
        if len(seqs) != len(set(seqs)):
            raise ValueError(f"{self.id}: duplicate ACL sequence numbers")
        return self


class Link(BaseModel):
    a: str
    b: str
    up: bool = True


class Snapshot(BaseModel):
    """One immutable-by-convention version of the network (config + topology)."""
    version: int = 1
    parent_version: int | None = None
    note: str = ""
    devices: list[Device]
    links: list[Link]

    @model_validator(mode="after")
    def _links_reference_devices(self) -> "Snapshot":
        ids = {d.id for d in self.devices}
        if len(ids) != len(self.devices):
            raise ValueError("duplicate device ids")
        for l in self.links:
            if l.a not in ids or l.b not in ids:
                raise ValueError(f"link {l.a}-{l.b} references unknown device")
        return self

    def device(self, device_id: str) -> Device:
        for d in self.devices:
            if d.id == device_id:
                return d
        raise KeyError(device_id)


class Flow(BaseModel):
    """A traffic expectation between two devices, e.g. app-01 -> db-01 tcp/5432."""
    name: str
    src_device: str
    dst_device: str
    proto: Literal["tcp", "udp", "icmp"] = "tcp"
    port: int | None = Field(default=None, ge=1, le=65535)


class Policy(BaseModel):
    required: list[Flow] = Field(default_factory=list)    # must be allowed
    forbidden: list[Flow] = Field(default_factory=list)   # must be blocked
