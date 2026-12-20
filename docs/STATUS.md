# Implementation and verification status

Baseline: cinematic UI commit 44044a0. Release hardening work preserves the application and
its simulation-only boundary.

| Component | State |
|---|---|
| Twin / ACL / preventive validation / firewall request workflow | Implemented; stateless graph/ACL model |
| Reachability | BFS on the graph after removing denying intermediate firewalls; no 10-hop cutoff. Negative evidence describes a shortest physical path, not all paths. |
| Verification | Exact candidate hash, record integrity check, policy recheck and human role gate |
| LangGraph | Retrieval, candidate ranking, verification, safety gate, approval interrupt, report |
| Durable API approval | Persisted verification envelope and report; no LLM replay on restart. Legacy pending investigations without envelopes must be rerun. |
| Database consistency | Conditional single-use decisions; request snapshot, status and audit commit atomically. Concurrent idempotent investigation creation handled. |
| Retrieval | BM25, fixture LSA, live Nomic/Qdrant, RRF, optional CPU cross-encoder |
| LLM | Local Ollama Qwen candidate ranking; strict schema, evidence IDs, limited retries, abstention |
| Model explainability | Raw rationale explicitly unverified. Distinguishes model preference from selected passing candidate. |
| Storage | SQLite (fixture), PostgreSQL (live), Redis embedding cache, Qdrant collections |
| Security | Local HTTP Basic roles, redaction, heuristic quarantine, tool allowlist. Shared demo requires live mode, accounts file, PostgreSQL and Redis. |
| UI | Cinematic React/Motion/TypeScript console; component tests and HTTP API contract tests |
| Telemetry | Optional OpenTelemetry graph/API spans and audit events |
| Docker / CI | Source-built frontend image, isolated Compose demo, CI PostgreSQL/contract/image gates configured. Hosted acceptance still required. |

## Evidence and limits

- Release source validation: 123 Python tests passed and 6 PostgreSQL-specific tests skipped;
  all 24 UI tests passed (including 7 fixture-backed HTTP contract tests), and the React build
  succeeded. PostgreSQL-specific tests, Docker build and actual Ollama acceptance must still
  be run on the target environment.

- Previous user-run live smoke passed with Ollama, Qdrant, PostgreSQL and Redis. The checked-in live
  result files are historical; not a rerun with this release candidate.
- Historical synthetic evaluation: 27 actionable cases resolved, 3 abstentions, 21/21 unsafe
  alternatives rejected. No detected leakage for tested patterns, not proof of PII safety.
- Both deterministic and LLM ranking achieved the same top-1 score on this small generated set.
  BM25 retrieved more relevant documents on this benchmark than neural retrieval. Do not tune on
  held-out data or claim that the LLM improved accuracy.
- Model prose is not a formal proof. The simulator cannot model routing protocols, NAT, VLAN or
  stateful traffic. A pass is limited to explicitly modeled flows.
- Pending approval serialization is an application-level verification envelope, not a distributed
  LangGraph checkpointer. The deployment remains single-worker; concurrent decision consistency
  is tested on SQLite and has separate PostgreSQL acceptance tests.
- Runbook corpus revisions can leave old Qdrant collections; no automatic garbage collection.
  Database schema uses additive creation, not a versioned migration framework. Audit is not
  tamper-proof. Role authentication is not enterprise SSO/tenant isolation.
- No full production security review, real enterprise incident dataset, load test, or deployment
  certification. Do not expose raw company data or real-world device access.
