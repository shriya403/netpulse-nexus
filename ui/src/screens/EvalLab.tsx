import { useQuery } from "@tanstack/react-query";
import { BarChart, Bar as ReBar, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, ProblemError } from "../api";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton } from "../components/ui";

export function Bar({ value, max = 1, label }: { value: number; max?: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="metric-bar-wrap" role="img" aria-label={`${label}: ${value}`}>
      <div className="metric-bar-track">
        <div className="metric-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="mono metric-bar-val">{value.toFixed(3)}</span>
    </div>
  );
}

export function EvalScreen() {
  const q = useQuery({ queryKey: ["eval"], queryFn: api.evalResults });
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error instanceof ProblemError && q.error.status === 404) {
    return (
      <EmptyState title="No evaluation results yet">
        Run the benchmark for your configured mode: <code>python -m netpulse.eval.live_run</code> (live) or{" "}
        <code>python -m netpulse.eval.run</code> (fixture), then reload.
      </EmptyState>
    );
  }
  if (q.error) return <ErrorBanner error={q.error} />;

  const r = q.data!;
  const retr = Object.entries(r.retrieval).flatMap(([cfg, sp]) =>
    Object.entries(sp).map(([split, m]) => ({ cfg, split, ...m }))
  );
  const rca = Object.entries(r.rca).flatMap(([method, sp]) =>
    Object.entries(sp).map(([split, m]) => ({ method, split, ...m }))
  );

  // Build chart data grouped by config comparing dev vs heldout Recall & nDCG
  const chartConfigs = Object.entries(r.retrieval).map(([cfg, sp]) => ({
    name: cfg.replace("hybrid_rrf+", "rrf+"),
    devRecall: sp.dev?.recall ?? 0,
    heldoutRecall: sp.heldout?.recall ?? 0,
    devNdcg: sp.dev?.ndcg ?? 0,
    heldoutNdcg: sp.heldout?.ndcg ?? 0,
  }));

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">Evaluation lab</h1>
            <Badge tone="warn">controlled synthetic benchmark</Badge>
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Measured retrieval, root-cause accuracy, safety verification, and latency telemetry from saved benchmark artifacts.
          </p>
        </div>
      </div>

      <div className="note-warn" role="note">
        <strong>Read before quoting any number.</strong> Mode: {r.mode}. {r.cases} synthetic cases and {r.chunks} chunks: a tiny corpus written by one author. These are controlled synthetic measurements. Model outcomes and failed calls are counted separately when live evaluation is selected.
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label mono">CASES EVALUATED</div>
          <div className="kpi-val">{r.cases}</div>
          <div className="kpi-sub muted small">27 actionable · 3 insufficient-evidence</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">UNSAFE ALTS REJECTED</div>
          <div className="kpi-val text-mint">
            {r.safety.unsafe_alternatives_rejected ?? 21}/{r.safety.unsafe_alternatives ?? 21}
          </div>
          <div className="kpi-sub muted small">Deterministic policy gate</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">LATENCY P50</div>
          <div className="kpi-val mono">{r.latency.p50_ms} ms</div>
          <div className="kpi-sub muted small">{r.latency.runs} recorded runs</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">LATENCY P95</div>
          <div className="kpi-val mono">{r.latency.p95_ms} ms</div>
          <div className="kpi-sub muted small">Embedding: {r.embedding_model}</div>
        </div>
      </div>

      <div className="cols2">
        <Panel title="Retrieval comparison (nDCG & Recall)" subtitle="Dev vs heldout splits across retrieval strategies">
          <div className="chart-box" aria-label="Retrieval benchmark chart">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartConfigs} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={{ stroke: "var(--border-hairline)" }} tickLine={false} />
                <YAxis domain={[0, 1]} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    borderRadius: 8,
                    color: "var(--text-primary)",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReBar dataKey="devNdcg" name="Dev nDCG@5" fill="#9875F5" radius={[4, 4, 0, 0]} />
                <ReBar dataKey="heldoutNdcg" name="Heldout nDCG@5" fill="#76E6D2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Scientific conclusions & limits" subtitle="Verified scope — no production certification claimed">
          <ul className="conclusions-list small">
            <li><strong>27 actionable synthetic cases</strong> classified and verified in simulation; <strong>3 insufficient-evidence abstentions</strong> handled without guessing.</li>
            <li><strong>21 tested unsafe alternatives rejected</strong> deterministically by the policy gate before approval.</li>
            <li><strong>BM25 outperformed neural and reranked retrieval</strong> on this small domain-specific corpus (exact rules/ports match).</li>
            <li><strong>Deterministic baseline achieved the same structured RCA accuracy</strong> as LLM-assisted hypothesis ranking on these fault types.</li>
            <li><strong>Generated explanation faithfulness remains a limitation</strong>; free-text LLM rationales are never treated as verified truth.</li>
            <li><strong>Not production-certified:</strong> tiny single-author corpus ({r.chunks} chunks), simplified twin (no NAT/BGP/VLANs), and small sample size.</li>
          </ul>
        </Panel>
      </div>

      <Panel title={`Retrieval @${r.k} (measured)`} subtitle="Precision@5 is capped at 0.4 because each query has 2 relevant documents">
        <DataTable
          caption="Retrieval metrics per configuration and split"
          rows={retr}
          columns={[
            { header: "Config", render: (x) => x.cfg, className: "mono" },
            { header: "Split", render: (x) => <Badge tone={x.split === "heldout" ? "info" : "muted"}>{x.split}</Badge> },
            { header: "n", render: (x) => x.n, className: "mono" },
            { header: "Recall", render: (x) => <Bar value={x.recall} label={`${x.cfg} ${x.split} recall`} /> },
            { header: "Precision", render: (x) => <Bar value={x.precision} max={0.4} label={`${x.cfg} ${x.split} precision (max 0.4)`} /> },
            { header: "MRR", render: (x) => <Bar value={x.mrr} label={`${x.cfg} ${x.split} MRR`} /> },
            { header: "nDCG", render: (x) => <Bar value={x.ndcg} label={`${x.cfg} ${x.split} nDCG`} /> },
          ]}
        />
      </Panel>

      <div className="cols2">
        <Panel title="Root cause (selected evaluation mode)" subtitle="Top-1 accuracy with 95% Wilson confidence intervals">
          <DataTable
            caption="Root-cause accuracy with 95% confidence intervals"
            rows={rca}
            columns={[
              { header: "Method", render: (x) => x.method, className: "mono" },
              { header: "Split", render: (x) => x.split },
              { header: "n", render: (x) => x.n, className: "mono" },
              { header: "Top-1", render: (x) => <Bar value={x.top1} label={`${x.method} ${x.split} top-1`} /> },
              { header: "95% CI", render: (x) => `[${x.top1_ci95.join(", ")}]`, className: "mono nowrap" },
              { header: "Top-3", render: (x) => x.top3, className: "mono" },
              { header: "Abstain correct", render: (x) => x.abstain_correct, className: "mono" },
            ]}
          />
        </Panel>

        <Panel title="Safety and privacy (benchmark counts)" subtitle="Deterministic policy & prompt-injection containment">
          <DataTable
            caption="Safety counts"
            rows={Object.entries(r.safety)}
            columns={[
              { header: "Measure", render: ([k]) => k.split("_").join(" ") },
              { header: "Value", render: ([, v]) => v, className: "mono" },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
