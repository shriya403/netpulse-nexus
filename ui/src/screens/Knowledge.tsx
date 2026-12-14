import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";

export function KnowledgeScreen() {
  const [q, setQ] = useState("app cannot reach database firewall deny");
  const [mode, setMode] = useState("hybrid");
  const [sub, setSub] = useState({ q: "app cannot reach database firewall deny", mode: "hybrid" });
  const res = useQuery({ queryKey: ["search", sub], queryFn: () => api.search(sub.q, sub.mode, 8) });
  return (
    <div className="stack">
      <h1 className="h1">Knowledge explorer</h1>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setSub({ q, mode }); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search query" size={46} />
        <fieldset className="radios"><legend className="sr-only">Retriever</legend>
          {["hybrid", "bm25", "dense"].map((m) => <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} /> {m}</label>)}
        </fieldset>
        <button className="btn primary" type="submit">Search</button>
      </form>
      <Panel title="Results">
        {res.isLoading ? <Skeleton /> : res.error ? <ErrorBanner error={res.error} /> : !res.data || res.data.results.length === 0 ? <EmptyState title="No results" /> : (
          <>
            <p className="muted">Embedding model: <span className="mono">{res.data.embedding_model}</span> (latent semantic analysis, not a neural model)</p>
            <DataTable caption="Retrieved runbook chunks" rows={res.data.results} rowClass={(r) => (r.quarantined ? "row-warn" : "")} columns={[
              { header: "Doc", render: (r) => `${r.doc_id} v${r.version}`, className: "mono" },
              { header: "Status", render: (r) => <StatusChip kind={r.status === "current" ? "ok" : "warn"} label={r.status} /> },
              { header: "Section", render: (r) => r.section }, { header: "Score", render: (r) => r.score, className: "mono" },
              { header: "Trust", render: (r) => r.quarantined ? <Badge tone="warn">QUARANTINED: {r.flags.join(", ")}</Badge> : <Badge tone="ok">no injection flags</Badge> },
              { header: "Excerpt", render: (r) => r.excerpt },
            ]} />
          </>
        )}
      </Panel>
    </div>
  );
}
