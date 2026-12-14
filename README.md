# NETPULSE NEXUS

Incident-investigation and change-validation assistant for enterprise networks.
**Recommendation-only; changes are applied to a simulation.** Built-in cases are synthetic; only import authorized sanitized configurations.

**New live integration:** see [Windows setup and verification](docs/LIVE-UPGRADE.md). Real-service acceptance is pending; fixture mode remains available.

See `docs/STATUS.md` for what is implemented, tested and not started.

## Run
    pip install -e ".[dev]"
    pytest -q                          # unit + integration tests
    python -m netpulse.eval.run        # writes results/eval_results.json
    python -m netpulse.eval.report     # writes results/REPORT.md from that JSON

## Run the app
    uvicorn netpulse.api.app:app      # http://127.0.0.1:8000  (UI at /, OpenAPI at /docs)

## UI (React)
    cd ui && npm install && npm run build     # output is served by the API at /
    npm test                                   # see ui/README.md for live contract tests

## What it does
Import an ACL, check a firewall-opening request, verify a least-privilege change against policy, approve it, and keep an audit trail. See `docs/ROADMAP.md` for what it cannot do yet.

## Docs
`docs/STATUS.md`, `THREAT-MODEL.md`, `DEMO-SCRIPT.md`, `PITCH.md`, `CROSS-QUESTIONS.md`, `TRACEABILITY.md`, `results/REPORT.md`

## Layout
    src/netpulse/twin/        network model, ACL evaluation, reachability, policy, changes, verification record
    src/netpulse/data/        runbook corpus, seeded incident generator
    src/netpulse/retrieval/   chunking, BM25, dense (LSA), RRF, filters, metrics
    src/netpulse/security/    injection detection, PII redaction, tool allowlist
    src/netpulse/agent/       deterministic diagnoser, LangGraph workflow
    src/netpulse/eval/        evaluation harness and report
    src/netpulse/api/         FastAPI service, SQLite store, static UI
    tests/ui/smoke.mjs        jsdom end-to-end UI check (needs `npm install` in tests/ui and a running server on :8765)
