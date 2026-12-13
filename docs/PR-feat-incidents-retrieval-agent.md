## feat: incident generator, retrieval, security layer, LangGraph workflow, eval harness
**What:** seeded incidents with hidden truth; runbook corpus; BM25/LSA/RRF retrieval with filters and metrics; injection/PII/tool-authorization layer; 6-node LangGraph with approval interrupt; reproducible eval and generated report.
**Why:** JD priorities: retrieval quality, measured evals, indirect-injection and PII safeguards, tests.
**Tested:** 53 pytest cases. Eval run: see results/REPORT.md.
**Found by eval:** chunk-level injection scanning missed a poisoned doc's benign chunks; fixed with document-level quarantine.
**Limits:** fixture diagnoser (no LLM); LSA instead of neural embeddings; tiny synthetic corpus.
