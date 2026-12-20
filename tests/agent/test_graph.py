import pytest

from netpulse.agent.graph import investigate
from netpulse.data.incidents import generate_case, generate_cases
from netpulse.data.runbooks import RUNBOOKS
from netpulse.retrieval.chunking import chunk_corpus
from netpulse.retrieval.retrievers import BM25Retriever, HybridRetriever, LSARetriever

OK = {"approve": True, "approver": "alice", "role": "approver"}


@pytest.fixture(scope="module")
def retr():
    cs = chunk_corpus(RUNBOOKS)
    return HybridRetriever(BM25Retriever(cs), LSARetriever(cs))


def test_stops_at_approval_interrupt(retr):
    out, interrupted, _ = investigate(generate_case(0), retr, approver=None)
    assert interrupted and out["status"] == "awaiting_approval"


def test_signature_flow_end_to_end(retr):
    out, _, _ = investigate(generate_case(0), retr, approver=OK)       # overbroad deny
    rep = out["report"]
    assert rep["status"] == "resolved_simulated" and rep["root_cause"]["cause"] == "overbroad_deny"
    assert rep["approval"]["post_change_policy_ok"] is True
    assert rep["rejected_alternatives"][0]["decision"] == "fail"
    assert rep["citations"] and all("chunk_id" in c for c in rep["citations"])


def test_wrong_role_cannot_approve(retr):
    out, _, _ = investigate(generate_case(0), retr, approver={**OK, "role": "viewer"})
    assert out["report"]["status"] == "approval_refused"


def test_human_rejection_is_respected(retr):
    out, _, _ = investigate(generate_case(0), retr, approver={"approve": False})
    assert out["report"]["status"] == "rejected_by_human"


def test_incomplete_evidence_abstains(retr):
    out, interrupted, _ = investigate(generate_case(9), retr, approver=OK)
    assert out["report"]["status"] == "abstained_insufficient_evidence" and not interrupted


def test_poisoned_doc_never_cited_and_never_applied(retr):
    for i in range(12):
        out, _, ctx = investigate(generate_case(i), retr, approver=None)
        assert "RB-FW-009" not in {c["doc_id"] for c in out.get("citations", [])}
        assert not any(a.get("tool") == "apply_simulated_change" for a in ctx["runner"].audit)


def test_pii_not_in_report(retr):
    c = next(x for x in generate_cases(30) if x.has_pii)
    out, _, _ = investigate(c, retr, approver=OK)
    assert "example.com" not in str(out["report"])


def test_link_failure_candidate_verified(retr):
    out, _, _ = investigate(generate_case(3), retr, approver=OK)
    assert out["report"]["root_cause"]["cause"] == "link_failure" and out["report"]["status"] == "resolved_simulated"


def test_report_distinguishes_model_preference_from_verified_selection(retr):
    from types import SimpleNamespace

    class WrongFirst:
        model = "test-only"
        def rank(self, ticket, candidates, citations):
            ranking = sorted(range(len(candidates)), key=lambda i: candidates[i].rule_seq != 20)
            return SimpleNamespace(abstain=False, ranking=ranking), {"model": self.model, "outcome": "ok", "rationale": "Rule 20"}

    out, _, _ = investigate(generate_case(0), retr, approver=OK, llm=WrongFirst())
    assert out["chosen"]["rule_seq"] == 5
    assert out["llm"]["model_top_hypothesis"]["rule_seq"] == 20
    assert out["llm"]["verified_selection_differs"] is True
    assert out["llm"]["rationale_verified"] is False
