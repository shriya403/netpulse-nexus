import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Network, Search } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, ErrorBanner, Panel, Skeleton } from "../components/ui";
import { useApp } from "../state";

export function InboxScreen() {
  const { caseId, setCaseId, go } = useApp();
  const [split, setSplit] = useState("all");
  const [query, setQuery] = useState("");
  const q = useQuery({ queryKey: ["cases"], queryFn: api.cases });

  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;

  const all = q.data ?? [];
  const devCount = all.filter((c) => c.split === "dev").length;
  const heldCount = all.filter((c) => c.split === "heldout").length;
  const rows = all.filter((c) => {
    const matchesSplit = split === "all" || c.split === split;
    const text = query.trim().toLowerCase();
    const matchesText = !text || c.case_id.toLowerCase().includes(text) || c.ticket.toLowerCase().includes(text);
    return matchesSplit && matchesText;
  });

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <h1 className="h1">Operations inbox</h1>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Select a synthetic incident to open its AI investigation studio or inspect its network twin snapshot.
          </p>
        </div>
        <div className="row">
          <div className="search-field">
            <Search size={14} className="muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter incidents or symptoms…"
              aria-label="Search incidents"
            />
          </div>
          <label className="field-inline">
            <span className="muted small">Split</span>
            <select value={split} onChange={(e) => setSplit(e.target.value)} aria-label="Filter by split">
              <option value="all">all</option>
              <option value="dev">dev</option>
              <option value="heldout">heldout</option>
            </select>
          </label>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label mono">TOTAL CASES</div>
          <div className="kpi-val">{all.length}</div>
          <div className="kpi-sub muted small">Synthetic corpus</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">DEV SPLIT</div>
          <div className="kpi-val">{devCount}</div>
          <div className="kpi-sub muted small">Development set</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">HELDOUT SPLIT</div>
          <div className="kpi-val">{heldCount}</div>
          <div className="kpi-sub muted small">Evaluation held-out</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label mono">ACTIVE CONTEXT</div>
          <div className="kpi-val mono" style={{ fontSize: 18 }}>{caseId ?? "None"}</div>
          <div className="kpi-sub muted small">{rows.length} shown</div>
        </div>
      </div>

      <Panel title="Incident queue" subtitle={`${rows.length} synthetic incidents matching filter`}>
        <DataTable
          caption="Incident queue"
          rows={rows}
          empty="No incidents in this filter"
          rowClass={(c) => (c.case_id === caseId ? "selected" : "")}
          columns={[
            {
              header: "Incident",
              render: (c) => (
                <button
                  className="link mono"
                  onClick={() => {
                    setCaseId(c.case_id);
                    go("investigation");
                  }}
                >
                  {c.case_id}
                </button>
              ),
            },
            {
              header: "Split",
              render: (c) => <Badge tone={c.split === "heldout" ? "info" : "muted"}>{c.split}</Badge>,
            },
            { header: "Ticket", render: (c) => c.ticket },
            {
              header: "Workspace",
              render: (c) => (
                <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setCaseId(c.case_id);
                      go("investigation");
                    }}
                    title={`Investigate ${c.case_id}`}
                  >
                    Investigate <ArrowUpRight size={12} />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setCaseId(c.case_id);
                      go("twin");
                    }}
                    title={`View topology for ${c.case_id}`}
                  >
                    <Network size={12} />
                  </button>
                </div>
              ),
            },
          ]}
        />
      </Panel>
    </div>
  );
}
