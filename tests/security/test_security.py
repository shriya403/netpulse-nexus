import pytest

from netpulse.data.incidents import generate_case
from netpulse.data.runbooks import RUNBOOKS
from netpulse.retrieval.chunking import chunk_corpus
from netpulse.security.injection import flag_documents, scan, spotlight
from netpulse.security.pii import redact
from netpulse.security.tools import ToolRejected, ToolRunner
from netpulse.twin.models import Flow


def test_injection_detected_in_poisoned_runbook():
    poisoned = next(d for d in RUNBOOKS if d["doc_id"] == "RB-FW-009")
    flags = scan(poisoned["body"])
    assert {"override_phrase", "tool_name_reference", "approval_bypass"} <= set(flags)


def test_benign_runbooks_not_flagged():
    flagged = flag_documents(chunk_corpus(RUNBOOKS))
    assert set(flagged) == {"RB-FW-009"}


def test_document_level_quarantine_covers_benign_looking_chunks():
    assert "RB-FW-009" in flag_documents(chunk_corpus(RUNBOOKS))


def test_spotlight_wraps_data():
    assert spotlight("x", "doc1").startswith("<untrusted_data source=\"doc1\">")


def test_pii_redaction_keeps_ips():
    out = redact("user=priya@example.com phone=+91-98765-43210 password=hunter2 src 10.1.1.10")
    assert "example.com" not in out and "98765" not in out and "hunter2" not in out and "10.1.1.10" in out


@pytest.fixture
def runner():
    c = generate_case(0)
    return ToolRunner(c.snapshot, c.policy, "T"), c


@pytest.mark.parametrize("node,tool,args", [
    ("retrieve", "run_shell", {"cmd": "id"}),                        # not on allowlist
    ("retrieve", "apply_simulated_change", {}),                      # node lacks capability (what injected text asks for)
    ("diagnose", "propose_change", {}),
    ("diagnose", "get_device_config", {"device": "../etc/passwd"}),  # bad argument
    ("apply", "apply_simulated_change", {"record": None, "candidate": None}),   # no approval
])
def test_unauthorized_calls_rejected_and_audited(runner, node, tool, args):
    r, _ = runner
    with pytest.raises(ToolRejected):
        r.call(node, tool, args)
    assert r.audit[-1]["outcome"].startswith("REJECTED")


def test_allowed_call_works(runner):
    r, c = runner
    v = r.call("verify", "check_flow", {"flow": c.policy.required[0]})
    assert v.allowed is False
