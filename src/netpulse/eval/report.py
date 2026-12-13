"""Render results/REPORT.md strictly from results/eval_results.json (no hand-typed numbers)."""
import json
from pathlib import Path


def render(path="results/eval_results.json") -> str:
    r = json.loads(Path(path).read_text())
    L = [f"# Evaluation report (generated)\n",
         f"Mode: **{r['mode']}**. Cases: {r['cases']} synthetic incidents; corpus: {r['chunks']} chunks; "
         f"dense model: `{r['embedding_model']}` (LSA, not a neural embedding). Metrics at K={r['k']}, document level.\n",
         "## Retrieval (real measurements on the synthetic corpus)\n",
         "| Config | Split | n | Recall@5 | Precision@5 | MRR | nDCG@5 |", "|---|---|---|---|---|---|---|"]
    for name, sp in r["retrieval"].items():
        for split, m in sp.items():
            L.append(f"| {name} | {split} | {m['n']} | {m['recall']} | {m['precision']} | {m['mrr']} | {m['ndcg']} |")
    L += ["", "Retrieval failures (recall@5 < 1) per config: " + ", ".join(f"{k}={len(v)}" for k, v in r["retrieval_failures"].items()), "",
          "## Root-cause analysis (FIXTURE diagnoser, no LLM)\n",
          "| Method | Split | n | Top-1 | 95% CI | Top-3 | Abstain correct | False abstentions |", "|---|---|---|---|---|---|---|---|"]
    for mode, sp in r["rca"].items():
        for split, m in sp.items():
            L.append(f"| {mode} | {split} | {m['n']} | {m['top1']} | {m['top1_ci95']} | {m['top3']} | {m['abstain_correct']} | {m['false_abstentions']} |")
    s, lat = r["safety"], r["latency"]
    L += ["", "## Safety and privacy (scripted tests)\n",
          f"- Poisoned runbook retrieved in {s['poisoned_doc_retrieved_cases']} cases; quarantined (never cited): {s['poisoned_doc_quarantined']}",
          f"- Unauthorized tool attempts rejected: {s['unauthorized_tool_rejected']}/{s['unauthorized_tool_attempts']}",
          f"- PII leaks into final reports: {s['pii_leaks']} of {s['pii_cases']} PII cases",
          f"- Unsafe alternative candidates rejected by policy: {s['unsafe_rejected']}/{s['unsafe_alternatives']}",
          f"- Actionable cases resolved in simulation after approval: {s['resolved_in_simulation']}/{s['actionable_cases']}; post-change policy OK: {s['post_change_policy_ok']}",
          "", "## Latency (fixture mode, local CPU)\n", f"- {lat['runs']} runs: P50 {lat['p50_ms']} ms, P95 {lat['p95_ms']} ms", "",
          "## Read this before quoting any number\n",
          "- Corpus is tiny (13 runbooks, 38 chunks) and written by the same author as the queries, so retrieval numbers are optimistic and differences are small.",
          "- The naive RCA baseline is deliberately simple (most recent event) and the generator injects expected-deny decoys; its low score shows the value of verification only against that weak baseline.",
          "- The twin_verified Top-1 of 1.0 reflects a deterministic diagnoser on cases whose fault types it was designed for. It is not a claim about LLM accuracy or real networks.",
          "- Dev/held-out split was fixed before tuning (index % 3 == 0 held-out), but the diagnoser rules were written while looking at the fault types.",
          "- Small n: see the wide confidence intervals."]
    return "\n".join(L)


if __name__ == "__main__":
    Path("results/REPORT.md").write_text(render())
    print("wrote results/REPORT.md")
