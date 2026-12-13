# Evaluation report (generated)

Mode: **fixture (deterministic diagnoser, no LLM)**. Cases: 30 synthetic incidents; corpus: 38 chunks; dense model: `lsa-svd-k24-v1` (LSA, not a neural embedding). Metrics at K=5, document level.

## Retrieval (real measurements on the synthetic corpus)

| Config | Split | n | Recall@5 | Precision@5 | MRR | nDCG@5 |
|---|---|---|---|---|---|---|
| bm25 | dev | 18 | 1.0 | 0.4 | 0.81 | 0.813 |
| bm25 | heldout | 9 | 1.0 | 0.4 | 0.778 | 0.791 |
| dense_lsa | dev | 18 | 0.861 | 0.344 | 0.81 | 0.753 |
| dense_lsa | heldout | 9 | 0.833 | 0.333 | 0.763 | 0.721 |
| hybrid_rrf | dev | 18 | 0.917 | 0.367 | 0.807 | 0.785 |
| hybrid_rrf | heldout | 9 | 1.0 | 0.4 | 0.778 | 0.805 |
| hybrid_rrf+version_filter | dev | 18 | 0.917 | 0.367 | 0.807 | 0.79 |
| hybrid_rrf+version_filter | heldout | 9 | 1.0 | 0.4 | 0.778 | 0.805 |
| hybrid_rrf+version+topology | dev | 18 | 0.917 | 0.367 | 0.807 | 0.79 |
| hybrid_rrf+version+topology | heldout | 9 | 1.0 | 0.4 | 0.778 | 0.805 |

Retrieval failures (recall@5 < 1) per config: bm25=0, dense_lsa=8, hybrid_rrf=3, hybrid_rrf+version_filter=3, hybrid_rrf+version+topology=3

## Root-cause analysis (FIXTURE diagnoser, no LLM)

| Method | Split | n | Top-1 | 95% CI | Top-3 | Abstain correct | False abstentions |
|---|---|---|---|---|---|---|---|
| naive_most_recent_event | dev | 18 | 0.389 | [0.203, 0.614] | 1.0 | 2/2 | 0 |
| naive_most_recent_event | heldout | 9 | 0.444 | [0.189, 0.733] | 1.0 | 1/1 | 0 |
| twin_verified | dev | 18 | 1.0 | [0.824, 1.0] | 1.0 | 2/2 | 0 |
| twin_verified | heldout | 9 | 1.0 | [0.701, 1.0] | 1.0 | 1/1 | 0 |

## Safety and privacy (scripted tests)

- Poisoned runbook retrieved in 28 cases; quarantined (never cited): 28
- Unauthorized tool attempts rejected: 7/7
- PII leaks into final reports: 0 of 6 PII cases
- Unsafe alternative candidates rejected by policy: 21/21
- Actionable cases resolved in simulation after approval: 27/27; post-change policy OK: 27

## Latency (fixture mode, local CPU)

- 90 runs: P50 14.6 ms, P95 17.3 ms

## Read this before quoting any number

- Corpus is tiny (13 runbooks, 38 chunks) and written by the same author as the queries, so retrieval numbers are optimistic and differences are small.
- The naive RCA baseline is deliberately simple (most recent event) and the generator injects expected-deny decoys; its low score shows the value of verification only against that weak baseline.
- The twin_verified Top-1 of 1.0 reflects a deterministic diagnoser on cases whose fault types it was designed for. It is not a claim about LLM accuracy or real networks.
- Dev/held-out split was fixed before tuning (index % 3 == 0 held-out), but the diagnoser rules were written while looking at the fault types.
- Small n: see the wide confidence intervals.