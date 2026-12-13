# Status (updated honestly after each module; numbers come from running the code)

| Component | State |
|---|---|
| Network twin: ACL first-match, reachability, policy, changes (ACL + link state), diff, SPOF/blast radius | Implemented, tested |
| VerificationRecord: candidate-hash binding, tamper / stale / role / re-check, Mode B preventive check | Implemented, tested |
| Seeded incident generator (30 cases, hidden ground truth, dev/held-out split, PII + incomplete-evidence cases) | Implemented, tested |
| Runbook corpus (13 docs incl. superseded v1 and a POISONED doc), heading-aware chunking, metadata | Implemented, tested |
| Retrieval: BM25, dense (LSA stand-in), RRF hybrid, version filter, topology filter, metrics | Implemented, measured |
| Security: injection detection (doc-level quarantine), spotlighting, PII redaction, tool allowlist + capabilities | Implemented, tested |
| LangGraph workflow: 6 nodes, conditional edges, approval interrupt, abstain/reject routes, step budget | Implemented, tested |
| Eval harness + generated report (results/REPORT.md) | Implemented; fixture mode only |
| FastAPI service, SSE | NOT STARTED |
| Postgres persistence / checkpoints, Qdrant, Redis, OpenSearch, pgvector | NOT STARTED (in-memory only) |
| Real LLM diagnoser (Ollama/API), neural embeddings, reranker | NOT STARTED |
| React UI, Docker Compose, CI | NOT STARTED |
| OpenTelemetry | NOT STARTED (audit log inside the report only) |

## Known limits
- Twin: graph connectivity + ACLs only; no routing protocols, NAT, VLAN tagging, stateful return traffic.
- Diagnosis is a deterministic fixture (no LLM). Retrieval supplies citations; it does not influence the diagnosis.
- "Dense" retrieval is LSA (TF-IDF + SVD), not a neural embedding model.
- Corpus and queries are written by one author; retrieval differences are small and optimistic.
- Eval found and fixed one real bug: per-chunk injection scanning let a poisoned doc's benign-looking chunks through; now document-level quarantine.
