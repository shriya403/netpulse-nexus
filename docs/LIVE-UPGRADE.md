# NETPULSE NEXUS — live integration handoff

## What changed
The existing LangGraph and deterministic candidate generator remain. In `NETPULSE_MODE=live`, a real Ollama `/api/chat` call ranks code-generated candidates, using redacted evidence and retrieved runbook excerpts. JSON Schema, strict Pydantic validation, bounded retries and ID checks constrain the output. Failure or model abstention produces no approved candidate; fixture output is never silently substituted. The model never receives a configuration-execution tool.

Neural embeddings call Ollama `/api/embed`, using Nomic document/query prefixes. Qdrant REST persists the current clean corpus in a content-addressed collection; old collections are not automatically deleted. BM25 + Qdrant RRF is the live default. An optional CPU cross-encoder can rerank actual retrieval hits. Quarantined or superseded chunks are excluded before model ingestion; lexical inspection remains available to review them. Long headings are split into bounded overlapping chunks. Redis caches validated vectors with TTL. A model tag change should use a new configured tag or clear the relevant cache/collections; automatic model digest pinning is not implemented.

PostgreSQL is a shared-schema alternative to SQLite, with schema creation on startup. Browser HTTP Basic uses salted PBKDF2 hashes in a private local JSON account file. Server-side identity limits permissions; the old role selector can only reduce authority. Approver/admin may approve, engineer may investigate, viewer is read-only. This is local authenticated access, not enterprise SSO. Use loopback only or TLS behind a correctly configured proxy; no internet-facing deployment. Optional OpenTelemetry console/OTLP tracing covers graph nodes and API requests, with no raw prompts in span attributes.

## Windows setup using the services already started
Keep Ollama and `netpulse-postgres`, `netpulse-qdrant`, `netpulse-redis` running. Do not start a second Compose stack. Extract this archive into a new directory, not over the old version.

```cmd
python -m venv .venv
.venv\Scripts\activate
python -m pip install -e ".[dev,live]"
python -m pytest -q
python scripts\start_live.py
```

Enter the PostgreSQL password previously set locally. Create an application approver password when prompted. Open http://127.0.0.1:8000/ and authenticate as `approver` using that application password. For an explicit local role-header-only demo, `python scripts\start_live.py --demo-auth`; this is NOT authentication. Switch the existing demo role selector to approver before approving a simulated candidate.

The old prebuilt bundle is shipped, with fixture-only labels corrected and a service status link. The source includes an improved system-health screen and model rationale display; **rebuild to use those changes**:

```cmd
cd ui
npm ci
npm run build
npm test
cd ..
```

In a second CMD window with the same venv:

```cmd
python scripts\verify_live.py
python -m netpulse.eval.live_run --cases 12
```

The smoke script uses the actual running application API and creates a clearly marked runbook plus simulation records. It checks service readiness, neural ingestion/retrieval, actual Ollama ranking, approval, abstention, and safe/unsafe requests. It deliberately fails if model output is invalid or abstains on the signature case. The live benchmark writes `results/live_eval_results.json`, separate from existing fixture results. Refresh Evaluation lab after it finishes. Do not report numbers until your run succeeds. Optional full 30-case benchmark: `python -m netpulse.eval.live_run --cases 30`.

Optional reranker: `python -m pip install -e ".[rerank]"`, then `python scripts\start_live.py --rerank`. This downloads a model, and has not been executed here. Set `NETPULSE_RERANKER` to the same model in the evaluation terminal if comparing reranking. Optional trace console: `python scripts\start_live.py --otel`. Check the `/api/v1/system` route for service probes; readiness is not proof of inference quality. Use a separate port if 8000 is occupied (`--port 8010`, and smoke `--url http://127.0.0.1:8010`).

## Verified in this authoring environment
- 56 original twin/retrieval/security tests passed before and after edits.
- 71 selected tests passed including existing generator tests and new MockTransport HTTP contract tests (Ollama/Qdrant), cache, SQLite and account verification. These use simulated HTTP servers, not real model inference or Qdrant.
- Python compilation and JS bundle syntax passed.
- Full pytest collection blocked: LangGraph unavailable, package downloads failed due to DNS. No real PostgreSQL/Redis, reranker, Docker, full UI build or browser tests were run here.

## Remaining limitations
- The LLM ranks a deterministic candidate set; not open-ended diagnosis or autonomous tool generation. Network investigation fixtures are synthetic; imported ACL request workflow is deterministic. No vendor routing/NAT/stateful semantics, no live device changes.
- The checked-in live evaluation files and previous Windows smoke results are historical; rerun on the current version. No independent real-world benchmark or performance claims. The API stores a durable verification envelope and completes the approval without replay; legacy pending rows without an envelope require rerun. Conditional decisions and related snapshot/audit writes are atomic; the service remains single-worker. Migration versioning, signed records, enterprise auth, background queues, OpenSearch, pgvector and Kubernetes are not finished. The PostgreSQL adapter and Redis client need actual integration validation. Existing SQLite data is not automatically migrated to PostgreSQL.
- Regex PII and heuristic injection detection are incomplete, not security guarantees. LLM selection is bounded by code, and network verification is limited to modeled flows. Audit is not tamper-proof.
- Use only synthetic or authorized sanitized configurations in a controlled simulation. No production deployment claim.
