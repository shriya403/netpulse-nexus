import pytest

from netpulse.data.runbooks import RUNBOOKS
from netpulse.retrieval.chunking import chunk_corpus, chunk_runbook
from netpulse.retrieval.filters import current_only
from netpulse.retrieval.metrics import mrr, ndcg_at_k, precision_at_k, recall_at_k
from netpulse.retrieval.retrievers import BM25Retriever, LSARetriever, rrf


@pytest.fixture(scope="module")
def chunks():
    return chunk_corpus(RUNBOOKS)


def test_chunking_is_heading_aware_with_metadata():
    cs = chunk_runbook(RUNBOOKS[0])
    assert [c.section for c in cs] == ["Symptom", "Diagnosis", "Resolution"]
    assert cs[0].chunk_id == "RB-FW-001@v2#0" and cs[0].status == "current"


def test_bm25_finds_link_runbook(chunks):
    top = BM25Retriever(chunks).search("interface changed state to down toward database switch", 3)
    assert top[0][0].doc_id in {"RB-LNK-001", "RB-SW-001"}


def test_dense_records_embedding_model_and_returns_results(chunks):
    d = LSARetriever(chunks)
    assert d.model.startswith("lsa-svd") and d.search("firewall deny rule database", 3)


def test_rrf_math_and_order():
    a, b, c = (type("C", (), {"chunk_id": x}) for x in "abc")
    fused = rrf([[a, b], [b, c]], k=60, top=3)
    scores = {x.chunk_id: s for x, s in fused}
    assert fused[0][0].chunk_id == "b"                       # appears in both lists
    assert scores["b"] == pytest.approx(1 / 62 + 1 / 61)


def test_version_filter_drops_superseded(chunks):
    res = [(c, 1.0) for c in chunks]
    assert all(c.status == "current" for c, _ in current_only(res))
    assert any(c.status == "superseded" for c, _ in res)


def test_metrics_known_values():
    ranked, rel = ["x", "a", "y", "b"], ["a", "b"]
    assert recall_at_k(ranked, rel, 2) == 0.5
    assert precision_at_k(ranked, rel, 4) == 0.5
    assert mrr(ranked, rel) == 0.5
    assert 0 < ndcg_at_k(ranked, rel, 4) < 1
    assert ndcg_at_k(["a", "b"], rel, 2) == pytest.approx(1.0)
