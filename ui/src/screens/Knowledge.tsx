import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FileWarning, Search, Upload } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { SearchResult } from "../types";

function UploadPanel() {
  const { role } = useApp();
  const qc = useQueryClient();
  const [d, setD] = useState({ doc_id: "", title: "", version: "1", tags: "firewall", body: "## Steps\n" });
  const up = useMutation({
    mutationFn: () =>
      api.uploadDoc(
        {
          doc_id: d.doc_id,
          title: d.title,
          body: d.body,
          version: Number(d.version),
          tags: d.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
        role
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["search"] });
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
  });
  const docs = useQuery({ queryKey: ["documents", up.data?.doc_id, up.data?.version], queryFn: api.documents });

  return (
    <Panel title="Ingest a runbook" subtitle={`Authorized runbook indexing · current role: ${role}`}>
      <p className="muted small" style={{ marginTop: 0 }}>
        Uploaded text is chunked, scanned for injection (a flagged document is quarantined as a whole), indexed and searchable immediately. Requires the approver role (currently: {role}).
      </p>
      <div className="form-grid">
        <label className="field-col">
          <span className="muted small">Document id</span>
          <input aria-label="Document id" placeholder="RB-XYZ-001" value={d.doc_id} onChange={(e) => setD({ ...d, doc_id: e.target.value })} />
        </label>
        <label className="field-col">
          <span className="muted small">Title</span>
          <input aria-label="Title" placeholder="Title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </label>
        <label className="field-col">
          <span className="muted small">Version</span>
          <input aria-label="Version" value={d.version} onChange={(e) => setD({ ...d, version: e.target.value })} />
        </label>
        <label className="field-col">
          <span className="muted small">Tags</span>
          <input aria-label="Tags" value={d.tags} onChange={(e) => setD({ ...d, tags: e.target.value })} />
        </label>
      </div>
      <label className="field-col" style={{ marginTop: 10 }}>
        <span className="muted small">Document body</span>
        <textarea className="code" rows={5} aria-label="Document body" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
      </label>
      <div className="controls">
        <button className="btn btn-primary" disabled={!d.doc_id || !d.title || up.isPending} onClick={() => up.mutate()}>
          <Upload size={14} /> Upload and index
        </button>
      </div>
      <ErrorBanner error={up.error} />
      {up.data && (
        <p role="status">
          <StatusChip
            kind={up.data.quarantined ? "warn" : "pass"}
            label={up.data.quarantined ? `quarantined: ${up.data.flags.join(", ")}` : `indexed ${up.data.chunks} chunk(s)`}
          />
        </p>
      )}
      {docs.data && (
        <div className="subblock">
          <h3>Indexed documents ({docs.data.length})</h3>
          <DataTable
            caption="Indexed documents"
            rows={docs.data}
            columns={[
              { header: "Doc", render: (x) => `${x.doc_id} v${x.version}`, className: "mono nowrap" },
              { header: "Status", render: (x) => <StatusChip kind={x.status === "current" ? "ok" : "warn"} label={x.status} /> },
              { header: "Trust", render: (x) => (x.quarantined ? <Badge tone="warn">QUARANTINED</Badge> : <Badge tone="ok">ok</Badge>) },
              { header: "Title", render: (x) => x.title },
            ]}
          />
        </div>
      )}
    </Panel>
  );
}

export function KnowledgeScreen() {
  const [q, setQ] = useState("app cannot reach database firewall deny");
  const [mode, setMode] = useState("hybrid");
  const [sub, setSub] = useState({ q: "app cannot reach database firewall deny", mode: "hybrid" });
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const res = useQuery({ queryKey: ["search", sub], queryFn: () => api.search(sub.q, sub.mode, 8) });

  const activePreview = selected ?? res.data?.results?.[0] ?? null;

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <h1 className="h1">Knowledge explorer</h1>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Search runbooks across hybrid, BM25, and dense indices with document-level injection quarantine inspection.
          </p>
        </div>
      </div>

      <form
        className="panel search-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setSelected(null);
          setSub({ q, mode });
        }}
      >
        <div className="search-field search-field-grow">
          <Search size={15} className="muted" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search query" placeholder="Search runbooks, ports, symptoms…" />
        </div>

        <fieldset className="radios segmented-radios">
          <legend className="sr-only">Retriever</legend>
          {["hybrid", "bm25", "dense"].map((m) => (
            <label key={m} className={`radio-pill ${mode === m ? "active" : ""}`}>
              <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />
              <span className="mono small">{m}</span>
            </label>
          ))}
        </fieldset>

        <button className="btn btn-primary" type="submit">
          Search
        </button>
      </form>

      <div className="split-editorial">
        <Panel
          title="Results"
          subtitle={
            res.data
              ? `Embedding: ${res.data.embedding_model} ${res.data.embedding_model.startsWith("lsa") ? "(LSA baseline, not neural)" : "(neural retrieval)"}`
              : "Matching runbook chunks"
          }
        >
          {res.isLoading ? (
            <Skeleton />
          ) : res.error ? (
            <ErrorBanner error={res.error} />
          ) : !res.data || res.data.results.length === 0 ? (
            <EmptyState title="No results" />
          ) : (
            <DataTable
              caption="Retrieved runbook chunks"
              rows={res.data.results}
              rowClass={(r) => `${r.quarantined ? "row-warn" : ""} ${activePreview?.chunk_id === r.chunk_id ? "selected" : ""}`.trim()}
              onRowClick={(r) => setSelected(r)}
              columns={[
                { header: "Doc", render: (r) => `${r.doc_id} v${r.version}`, className: "mono nowrap" },
                { header: "Status", render: (r) => <StatusChip kind={r.status === "current" ? "ok" : "warn"} label={r.status} /> },
                { header: "Section", render: (r) => r.section, className: "nowrap" },
                { header: "Score", render: (r) => r.score.toFixed(4), className: "mono nowrap" },
                {
                  header: "Trust",
                  render: (r) =>
                    r.quarantined ? (
                      <div className="flag-wrap">
                        <Badge tone="warn">QUARANTINED: {r.flags.join(", ")}</Badge>
                      </div>
                    ) : (
                      <Badge tone="ok">no injection flags</Badge>
                    ),
                },
                { header: "Excerpt", render: (r) => <span className="excerpt-cell">{r.excerpt}</span> },
              ]}
            />
          )}
        </Panel>

        <Panel title="Document inspector" subtitle="Selected chunk preview & quarantine audit">
          {!activePreview ? (
            <EmptyState title="Select a chunk">Click any retrieved runbook chunk to inspect its full excerpt and trust flags.</EmptyState>
          ) : (
            <div className="stack">
              <div className="row">
                <BookOpen size={15} className="violet-icon" />
                <span className="mono">{activePreview.chunk_id}</span>
                <StatusChip kind={activePreview.status === "current" ? "ok" : "warn"} label={activePreview.status} />
              </div>

              <dl className="kv">
                <dt>Document</dt>
                <dd className="mono">{activePreview.doc_id} v{activePreview.version}</dd>
                <dt>Section</dt>
                <dd>{activePreview.section}</dd>
                <dt>Score</dt>
                <dd className="mono">{activePreview.score.toFixed(4)}</dd>
              </dl>

              {activePreview.quarantined ? (
                <div className="note-warn">
                  <div className="row">
                    <FileWarning size={15} />
                    <strong>Document Quarantined</strong>
                  </div>
                  <p className="small" style={{ margin: "6px 0" }}>
                    Flagged by injection defense. Never shown to an LLM and never cited in investigation reports.
                  </p>
                  <div className="flag-wrap">
                    {activePreview.flags.map((f) => (
                      <Badge key={f} tone="warn">{f}</Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="note-ok small">Verified clean — no prompt-injection markers detected.</div>
              )}

              <div>
                <h3>Excerpt</h3>
                <div className="excerpt-preview">{activePreview.excerpt}</div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <UploadPanel />
    </div>
  );
}
