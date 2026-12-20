# Threat model (STRIDE-style, for this prototype)

Assets: the network configuration (simulated), the approval decision, incident evidence, personal data in logs.
Trust boundaries: untrusted = runbook text, log lines, ticket text, tool outputs. Trusted = code, policy, the twin.

| # | Threat | Control (where) | Test | Residual risk |
|---|---|---|---|---|
| 1 | Indirect prompt injection in a retrieved runbook tries to trigger a tool or skip approval | Heuristic detection + document-level quarantine (`security/injection.py`); capabilities per graph node granted by code (`security/tools.py`); approval gate in `verification.approve` | `test_security.py`, `test_graph.py::test_poisoned_doc_never_cited_and_never_applied`, eval safety suite | Heuristics are bypassable (paraphrase, other languages). Layer 3 (code authorization) does not depend on them. Live LLM schema/ID validation and bounded retries are implemented; heuristic quarantine is incomplete |
| 2 | Agent calls an unlisted/forbidden tool or bad arguments | Allowlist, node capability check, argument validation, audit of every call | parametrized rejection tests; eval: 7/7 scripted attacks rejected | Only the tools implemented here are covered |
| 3 | Approving something other than what was verified (swap after review) | Candidate-content hash bound to the record; stale/tampered/failed records fail closed; policy re-check at approval | `test_verification.py` (stale, tampered, forged decision) | Hash is not a signature: an attacker who can recompute `record_id` can forge. Needs signing + key management |
| 4 | Unauthorized approver | Role check in `approve` | wrong-role tests, API viewer test | Fixture role header is not authentication. Live local Basic auth binds role to configured account. Shared demo requires auth; no enterprise SSO |
| 5 | PII / secrets leak into logs, audit, reports or model input | Regex redaction before audit/model (`security/pii.py`) | redaction tests; eval: 0 leaks in 6 PII cases | Regex misses names, free-text PII. Presidio/NER recommended |
| 6 | Unsafe "fix" that restores service but opens forbidden access | Deterministic required + forbidden connectivity check on the candidate | scenario tests; eval: 21/21 unsafe alternatives rejected | Only as good as the policy definition and the simplified model |
| 7 | Tampering with audit history | API exposes no update/delete for audit rows | n/a | SQLite/PostgreSQL audit rows are not tamper-evident. Needs append-only/WORM store or hash chain |
| 8 | Denial of service via runaway agent loops | Step budget (MAX_STEPS), BFS on graph with denying firewalls removed, query length cap | partially tested | No per-user rate limiting; model requests have HTTP timeouts. Use controlled authenticated temporary sharing only |
| 9 | Using the system against real networks | No live network-device I/O; simulation only; no shell tool | by construction | Future real integrations need a new review |

Out of scope today: supply-chain attacks, multi-tenant isolation, secrets management, TLS/transport security.
