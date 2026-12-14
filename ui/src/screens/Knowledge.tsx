import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useApp } from "../state";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";

function UploadPanel() {
  const { role } = useApp();
  const qc = useQueryClient();
  const [d, setD] = useState({ doc_id: "", title: "", version: "1", tags: "firewall", body: "## Steps\n" });
  const up = useMutation({
    mutationFn: () => api.uploadDoc({ doc_id: d.doc_id, title: d.title, body: d.body, version: Number(d.version), tags: d.tags.split(",").map((t) => t.trim()).filter(Boolean) }, role),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["search"] }); qc.invalidateQueries({ queryKey: ["documents"] }); },
  });
  const docs = useQuery({ queryKey: ["documents", up.data?.doc_id, up.data?.version], queryFn: api.documents });
  return (
    <Panel title="Ingest a runbook">
      <p className="muted">Uploaded text is chunked, scanned for injection (a flagged document is quarantined as a whole), indexed and searchable immediately. Requires the approver role (currently: {role}).</p>
      <div className="controls">
        <input aria-label="Document id" placeholder="RB-XYZ-001" value={d.doc_id} onChange={(e) => setD({ ...d, doc_id: e.target.value })} />
        <input aria-label="Title" placeholder="Title" size={30} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <input aria-label="Version" size={3} value={d.version} onChange={(e) => setD({ ...d, version: e.target.value })} />
        <input aria-label="Tags" size={18} value={d.tags} onChange={(e) => setD({ ...d, tags: e.target.value })} />
      </div>
      <textarea className="code" rows={5} aria-label="Document body" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
      <div className="controls"><button className="btn primary" disabled={!d.doc_id || !d.title || up.isPending} onClick={() => up.mutate()}>Upload and index</button></div>
      <ErrorBanner error={up.error} />
      {up.data && <p role="status"><StatusChip kind={up.data.quarantined ? "warn" : "pass"} label={up.data.quarantined ? `quarantined: ${up.data.flags.join(", ")}` : `indexed ${up.data.chunks} chunk(s)`} /></p>}
      {docs.data && (
        <DataTable caption="Indexed documents" rows={docs.data} columns={[
          { header: "Doc", render: (x) => `${x.doc_id} v${x.version}`, className: "mono" },
          { header: "Status", render: (x) => <StatusChip kind={x.status === "current" ? "ok" : "warn"} label={x.status} /> },
          { header: "Trust", render: (x) => x.quarantined ? <Badge tone="warn">QUARANTINED</Badge> : <Badge tone="ok">ok</Badge> },
          { header: "Title", render: (x) => x.title },
        ]} />
      )}
    </Panel>
  );
}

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
            <p className="muted">Embedding model: <span className="mono">{res.data.embedding_model}</span> {res.data.embedding_model.startsWith("lsa") ? "(LSA baseline, not neural)" : "(neural retrieval)"}</p>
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
      <UploadPanel />
    </div>
  );
}
