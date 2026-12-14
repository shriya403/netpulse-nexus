# From prototype to a deployable, genuinely useful tool

## What the tool honestly does today (verified by tests)
1. Imports a firewall ACL (Cisco-style extended ACL subset) into a network snapshot with a policy (required / forbidden flows).
2. Answers a firewall-opening request: already allowed? If not, finds the blocking firewall on the shortest path, proposes ONE least-privilege permit, verifies it against the policy, and refuses to pass anything that opens a forbidden path.
3. Binds a human approval to the exact verified candidate (hash), rejects stale/tampered records and unauthorised roles, and saves the result as a new snapshot version.
4. Ingests runbooks (chunk, scan for injection, index, version-aware), and investigates incidents with hybrid retrieval, a deterministic diagnoser, an approval gate and an audit trail.

## What it cannot do yet (be upfront with anyone evaluating it)
- Real device configs beyond the ACL subset above: no vendor-specific syntax (ASA objects/groups, Palo Alto, Fortinet, iptables, cloud security groups), NAT, VRFs, zones-as-policy.
- Routing/L2 behaviour: it models connectivity + ACLs only. A request can look fine here and still fail on the real network (routing, NAT, asymmetric paths, stateful inspection).
- No LLM has been run. The LLM layer is the next milestone; the diagnoser is a deterministic parser.
- No authentication: roles are an `X-Role` header. Single-process state; SQLite.
- Evaluation is on synthetic data written by the same author.

## Milestones, in order of value
| # | Milestone | Done means |
|---|---|---|
| 1 | **Real LLM diagnosis** (Ollama or API) behind the existing validation: LLM only reorders deterministic candidates, output is schema-validated, retries + circuit breaker + deterministic fallback | Eval run with a real model on YOUR machine; report both fixture and model results separately |
| 2 | **Parsers for the configs you actually have** (pick ONE real source first, e.g. exported ASA / iptables / AWS security groups) | Import of real (sanitised) configs with round-trip tests; unsupported lines refused with line numbers |
| 3 | **Real auth + RBAC** (OIDC/SSO or at least signed tokens), approver identity from the token, signed verification records | No role from headers; records verifiable by signature |
| 4 | **PostgreSQL** (replace SQLite store + LangGraph checkpointer) with migrations (Alembic) | Pending approvals survive restart; integration tests run against a real Postgres |
| 5 | **Qdrant + neural embeddings (e.g. nomic-embed-text) + cross-encoder reranker** | Retrieval eval re-run; keep a component only if the measured numbers justify it |
| 6 | **Redis** only if there is a measured need (retrieval cache, background jobs for long investigations) | Cache-hit / latency numbers |
| 7 | **Docker Compose + CI** (Dockerfile and workflow already written but never executed) | `docker compose up` works on a clean machine; CI green on GitHub |
| 8 | **OpenTelemetry** traces for graph nodes, tools, retrieval, LLM calls | Trace screenshot from a real collector |
| 9 | **Pilot with real engineers** on sanitised data; measure time-to-review and false-pass rate | Interview notes and measured numbers, not assumptions |

Deployment note: do NOT put this in front of real change workflows until at least milestones 1-4 are done and reviewed; today it is a decision-support prototype whose verdicts depend on a simplified model.
