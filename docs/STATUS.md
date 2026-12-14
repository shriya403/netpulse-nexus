# Status (updated honestly after each module; numbers come from running the code)

| Component | State |
|---|---|
| Network twin: ACL first-match, reachability, policy, changes (ACL + link state), diff, SPOF/blast radius | Implemented, tested |
| VerificationRecord: candidate-hash binding, tamper / stale / role / re-check, Mode B preventive check | Implemented, tested |
| ACL importer (Cisco-style extended ACL subset; refuses unsupported lines with line numbers) | Implemented, tested |
| Firewall-opening request check (least-privilege candidate, policy verification, forbidden-path rejection, hash-bound approval, new snapshot version) | Implemented, tested (API + UI + live contract tests) |
| Runbook upload (role-controlled, versioned, injection-quarantined, persisted, searchable immediately) | Implemented, tested |
| Seeded incident generator (30 cases, hidden ground truth, dev/held-out split, PII + incomplete-evidence cases) | Implemented, tested |
| Runbook corpus (13 docs incl. superseded v1 and a POISONED doc), heading-aware chunking, metadata | Implemented, tested |
| Retrieval: BM25, dense (LSA stand-in), RRF hybrid, version filter, topology filter, metrics | Implemented, measured |
| Security: injection detection (doc-level quarantine), spotlighting, PII redaction, tool allowlist + capabilities | Implemented, tested |
| LangGraph workflow: 6 nodes, conditional edges, approval interrupt, abstain/reject routes, step budget | Implemented, tested |
| Eval harness + generated report (results/REPORT.md) | Implemented; fixture mode only |
| FastAPI service (/api/v1, problem+json, request IDs, idempotency, approval flow, Mode B, search, chunk inspection, eval) | Implemented, tested (13 API tests). No SSE |
| React + TypeScript UI (8 screens, React Flow topology, TanStack Query) | Implemented; type-check, 17 stubbed tests, 4 live-backend contract tests, production build, served by FastAPI. NOT visually reviewed in a real browser; React Flow graph not rendered in tests |
| Dependency-free fallback UI at /legacy | Implemented; 11-check jsdom smoke (`tests/ui/smoke.mjs`) |
| SQLite persistence (investigations, audit events) | Implemented |
| Postgres, Qdrant, Redis, OpenSearch, pgvector | NOT STARTED (in-memory/SQLite only) |
| Real LLM diagnoser (Ollama/API), neural embeddings, reranker | NOT STARTED |
| Dockerfile, docker-compose, GitHub Actions workflow | Written, NOT executed (no Docker in authoring sandbox; CI gate logic checked locally) |
| async endpoints, mypy, Presidio, reranker, K8s | NOT DONE |
| OpenTelemetry | NOT STARTED (audit log inside the report only) |

## Known limits
- Twin: graph connectivity + ACLs only; no routing protocols, NAT, VLAN tagging, stateful return traffic.
- Diagnosis is a deterministic fixture (no LLM). Retrieval supplies citations; it does not influence the diagnosis.
- "Dense" retrieval is LSA (TF-IDF + SVD), not a neural embedding model.
- Corpus and queries are written by one author; retrieval differences are small and optimistic.
- Eval found and fixed one real bug: per-chunk injection scanning let a poisoned doc's benign-looking chunks through; now document-level quarantine.
