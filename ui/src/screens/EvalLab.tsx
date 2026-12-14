import { useQuery } from "@tanstack/react-query";
import { api, ProblemError } from "../api";
import { DataTable, EmptyState, ErrorBanner, Panel, Skeleton } from "../components/ui";

export function Bar({ value, max = 1, label }: { value: number; max?: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="bar" role="img" aria-label={`${label}: ${value}`}>
      <div className="bar-fill" style={{ width: `${pct}%` }} /><span className="mono bar-num">{value}</span>
    </div>
  );
}

export function EvalScreen() {
  const q = useQuery({ queryKey: ["eval"], queryFn: api.evalResults });
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error instanceof ProblemError && q.error.status === 404) {
    return <EmptyState title="No evaluation results yet">Run the benchmark for your configured mode: <code>python -m netpulse.eval.live_run</code> (live) or <code>python -m netpulse.eval.run</code> (fixture), then reload.</EmptyState>;
  }
  if (q.error) return <ErrorBanner error={q.error} />;
  const r = q.data!;
  const retr = Object.entries(r.retrieval).flatMap(([cfg, sp]) => Object.entries(sp).map(([split, m]) => ({ cfg, split, ...m })));
  const rca = Object.entries(r.rca).flatMap(([method, sp]) => Object.entries(sp).map(([split, m]) => ({ method, split, ...m })));
  return (
    <div className="stack">
      <h1 className="h1">Evaluation lab</h1>
      <div className="note-warn" role="note">
        <strong>Read before quoting any number.</strong> Mode: {r.mode}. {r.cases} synthetic cases and {r.chunks} chunks: a tiny corpus written by one author. These are controlled synthetic measurements. Model outcomes and failed calls are counted separately when live evaluation is selected.
      </div>
      <Panel title={`Retrieval @${r.k} (measured)`}>
        <DataTable caption="Retrieval metrics per configuration and split" rows={retr} columns={[
          { header: "Config", render: (x) => x.cfg, className: "mono" }, { header: "Split", render: (x) => x.split }, { header: "n", render: (x) => x.n },
          { header: "Recall", render: (x) => <Bar value={x.recall} label={`${x.cfg} ${x.split} recall`} /> },
          { header: "Precision", render: (x) => <Bar value={x.precision} max={0.4} label={`${x.cfg} ${x.split} precision (max 0.4)`} /> },
          { header: "MRR", render: (x) => <Bar value={x.mrr} label={`${x.cfg} ${x.split} MRR`} /> },
          { header: "nDCG", render: (x) => <Bar value={x.ndcg} label={`${x.cfg} ${x.split} nDCG`} /> },
        ]} />
        <p className="muted">Precision@5 is capped at 0.4 here because each query has 2 relevant documents.</p>
      </Panel>
      <Panel title="Root cause (selected evaluation mode)">
        <DataTable caption="Root-cause accuracy with 95% confidence intervals" rows={rca} columns={[
          { header: "Method", render: (x) => x.method, className: "mono" }, { header: "Split", render: (x) => x.split }, { header: "n", render: (x) => x.n },
          { header: "Top-1", render: (x) => <Bar value={x.top1} label={`${x.method} ${x.split} top-1`} /> },
          { header: "95% CI", render: (x) => `[${x.top1_ci95.join(", ")}]`, className: "mono" },
          { header: "Top-3", render: (x) => x.top3 }, { header: "Abstain correct", render: (x) => x.abstain_correct },
        ]} />
      </Panel>
      <Panel title="Safety and privacy (benchmark counts)">
        <DataTable caption="Safety counts" rows={Object.entries(r.safety)} columns={[
          { header: "Measure", render: ([k]) => k.split("_").join(" ") }, { header: "Value", render: ([, v]) => v, className: "mono" },
        ]} />
        <p className="muted">Latency (selected evaluation mode): {r.latency.runs} runs, P50 {r.latency.p50_ms} ms, P95 {r.latency.p95_ms} ms.</p>
      </Panel>
    </div>
  );
}
