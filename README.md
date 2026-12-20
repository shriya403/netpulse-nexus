# NETPULSE NEXUS

**Evidence-grounded AI assistance for network incident investigation and safe simulated firewall change validation.**

NETPULSE NEXUS combines Python/FastAPI, LangGraph, React/TypeScript, local Ollama inference,
Nomic embeddings, Qdrant, PostgreSQL and Redis. It ranks code-generated hypotheses using
runbooks and logs, then independently checks a proposed change against required and forbidden
flows. Human approval is bound to the verified simulation. It never writes to a real firewall.

## Run locally

```sh
python -m pip install -e ".[dev,live]"
cd ui
npm ci
npm run build
cd ..
python -m pytest -q
python -m uvicorn netpulse.api.app:app
```

Open http://127.0.0.1:8000/. Default fixture mode is deterministic and explicitly not live LLM
inference. For the real local stack, see [live setup](docs/LIVE-UPGRADE.md).
The UI source is authoritative; rebuild it after pulling changes. Docker builds it from source.

## Share the full live stack without paid hosting

See [isolated authenticated demonstration](docs/SHARED-DEMO.md). It is designed for Docker Desktop
and an existing local Ollama installation. A temporary authenticated HTTPS link is a demonstration,
not an always-on cloud deployment or production certification.

## Evidence

Historical local live runs: [LLM + retrieval results](results/live_eval_results.json),
[reranker comparison](results/live_reranked_results.json). Both use 30 synthetic incidents.
The deterministic and LLM-assisted top-1 scores are both 1.0 on the small benchmark; the LLM
did not improve accuracy in that experiment. BM25 held-out Recall@5 was 1.0, hybrid 0.944,
neural 0.833. No external network, financial impact or MTTR improvement is claimed.

See [status and limitations](docs/STATUS.md), [threat model](docs/THREAT-MODEL.md),
[demo script](docs/DEMO-SCRIPT.md), [cross-questions](docs/CROSS-QUESTIONS.md) and
[architecture/UI](DESIGN.md).

## Layout

- `src/netpulse/twin`: topology, ACLs, reachability, policy, verification
- `src/netpulse/agent`: LangGraph investigation and deterministic approval
- `src/netpulse/retrieval`, `llm`, `security`: retrieval, model validation, safety controls
- `src/netpulse/api`: FastAPI, SQLite/PostgreSQL persistence
- `src/netpulse/eval`: reproducible fixture/live evaluation
- `ui`: cinematic React console, component and API contract tests

Only synthetic or explicitly authorized sanitized data. Do not use as a live network control plane.
