# JD requirement -> feature -> test (only things that exist and were run)

| JD item | Feature | Test / evidence |
|---|---|---|
| Python, typing | Pydantic models, typed state | all tests; no mypy run yet (NOT done) |
| REST APIs, error handling | `/api/v1`, problem+json, request IDs, idempotency | `tests/agent/test_api.py` |
| Async programming | **Not implemented** (sync endpoints in threadpool) | n/a: say so honestly |
| Git workflow | feature branches, conventional commits, PR notes in `docs/PR-*.md` | `git log` |
| Prompt design, JSON output, tool calling | Tool runner with schemas/allowlist. **No LLM prompts yet** | `tests/security/test_security.py` |
| Agent framework (LangGraph) | 6-node graph, conditional edges, interrupt | `tests/agent/test_graph.py` |
| Chunking, embeddings, vector vs keyword vs hybrid, reranking | heading-aware chunks, BM25, LSA, RRF. **No reranker** | `tests/retrieval/test_retrieval.py`; `results/REPORT.md` |
| Evaluation sets, automated evals | generator + harness + generated report | `tests/eval/test_generator.py`; `python -m netpulse.eval.run` |
| Prompt injection (indirect), PII | quarantine, spotlighting, redaction | security tests; eval safety suite |
| Unit + integration tests, mocks vs integration | 65 pytest cases (+ UI smoke); no real DB/Qdrant integration (NOT done) | `pytest -q`; `tests/ui/smoke.mjs` |
| Debugging, logs | request IDs, audit events | API tests |
| Vector DBs (Qdrant/OpenSearch/pgvector), PostgreSQL, Redis | **Not implemented** (in-memory/SQLite) | n/a |
| Networking basics | ACLs, reachability, zones, SPOF | `tests/twin/*` |
| Observability (OpenTelemetry) | **Not implemented**; audit trail only | n/a |
| Docker, K8s | Dockerfile + compose written, **not built/run**; no K8s | n/a |
| CI/CD | workflow written, **not run on GitHub** | n/a |
| Document ingestion (upload, chunk, embed, index, retrieve) | `POST /documents`, `retrieval/index.py` | `tests/agent/test_workflow_api.py` |
| Frontend (React/TS) | `ui/` with Vitest tests | `cd ui && npm test`; live contract tests |
| Public repo | push this repo to GitHub with README | you must do this |
