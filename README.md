# NETPULSE NEXUS

Incident-investigation and change-validation assistant for enterprise networks.
**All data is synthetic. Recommendation-only; changes are applied to a simulation.**

See `docs/STATUS.md` for what is implemented, tested and not started.

## Run
    pip install -e ".[dev]"
    pytest -q                          # unit + integration tests
    python -m netpulse.eval.run        # writes results/eval_results.json
    python -m netpulse.eval.report     # writes results/REPORT.md from that JSON

## Layout
    src/netpulse/twin/        network model, ACL evaluation, reachability, policy, changes, verification record
    src/netpulse/data/        runbook corpus, seeded incident generator
    src/netpulse/retrieval/   chunking, BM25, dense (LSA), RRF, filters, metrics
    src/netpulse/security/    injection detection, PII redaction, tool allowlist
    src/netpulse/agent/       deterministic diagnoser, LangGraph workflow
    src/netpulse/eval/        evaluation harness and report
