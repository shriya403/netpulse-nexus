import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, DiffView, EmptyState, ErrorBanner, Panel, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { RequestRow } from "../types";

const KIND: Record<string, string> = {
  pending: "pending",
  approved: "pass",
  pass: "pass",
  fail: "fail",
  rejected: "fail",
  refused: "fail",
  needs_review: "warn",
  already_permitted: "ok",
};

export function RequestsScreen() {
  const qc = useQueryClient();
  const { role, setRole } = useApp();
  const snaps = useQuery({ queryKey: ["snapshots"], queryFn: api.snapshots });
  const [sid, setSid] = useState("");
  const [form, setForm] = useState({ src_device: "", dst_device: "", proto: "tcp", port: "", reason: "" });
  const [acl, setAcl] = useState({ name: "imported ACL", firewall_id: "fw-core", text: "" });
  const [cur, setCur] = useState<RequestRow | null>(null);
  const detail = useQuery({ queryKey: ["snapshot", sid], queryFn: () => api.snapshot(sid), enabled: !!sid });
  const reqs = useQuery({ queryKey: ["requests"], queryFn: api.requests });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["snapshots"] });
    qc.invalidateQueries({ queryKey: ["requests"] });
  };

  const loadExample = useMutation({
    mutationFn: async () => api.createSnapshot(await api.exampleSnapshot()),
    onSuccess: (r) => {
      setSid(r.id);
      refresh();
    },
  });
  const doImport = useMutation({
    mutationFn: () => api.importAcl({ name: acl.name, base_snapshot_id: sid, firewall_id: acl.firewall_id, acl_text: acl.text }),
    onSuccess: (r) => {
      setSid(r.id);
      refresh();
    },
  });
  const submit = useMutation({
    mutationFn: () => api.createRequest(sid, { ...form, port: form.port ? Number(form.port) : null }),
    onSuccess: (r) => {
      setCur(r);
      refresh();
    },
  });
  const decide = useMutation({
    mutationFn: (approve: boolean) => api.decideRequest(cur!.id, approve, role),
    onSuccess: (r) => {
      setCur(r);
      refresh();
      if (r.new_snapshot_id) qc.invalidateQueries({ queryKey: ["snapshots"] });
    },
  });

  const devices = (detail.data?.snapshot.devices ?? []).filter((d) => d.ip);
  const res = cur?.result;

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">Firewall requests</h1>
            <Badge tone="warn">snapshot model only</Badge>
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Check a requested opening against a network snapshot, get a least-privilege candidate, verify it against policy, and approve it. Applied to the snapshot model only.
          </p>
        </div>
      </div>

      <div className="cols2">
        <Panel title="1 · Network snapshot" subtitle="Select a baseline or import Cisco-style extended ACLs">
          <div className="controls">
            <select aria-label="Snapshot" value={sid} onChange={(e) => setSid(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
              <option value="">select a snapshot…</option>
              {snaps.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (v{s.version}, {s.id})
                </option>
              ))}
            </select>
            <button className="btn btn-secondary" onClick={() => loadExample.mutate()} disabled={loadExample.isPending}>
              Load example network
            </button>
          </div>

          {detail.data && (
            <div style={{ marginTop: 8 }}>
              <StatusChip
                kind={detail.data.policy_ok ? "pass" : "fail"}
                label={detail.data.policy_ok ? "snapshot satisfies policy" : "snapshot violates policy"}
              />
            </div>
          )}
          <ErrorBanner error={loadExample.error ?? snaps.error} />
          {detail.data && detail.data.violations.length > 0 && (
            <ul className="clean-list mono small text-bad" style={{ marginTop: 8 }}>
              {detail.data.violations.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          )}

          <details className="acl-details" style={{ marginTop: 12 }}>
            <summary>Import a firewall ACL (Cisco-style extended ACL subset)</summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <div className="controls">
                <input aria-label="New snapshot name" value={acl.name} onChange={(e) => setAcl({ ...acl, name: e.target.value })} />
                <input aria-label="Firewall device id" value={acl.firewall_id} onChange={(e) => setAcl({ ...acl, firewall_id: e.target.value })} />
              </div>
              <textarea
                className="code"
                rows={5}
                aria-label="ACL text"
                value={acl.text}
                onChange={(e) => setAcl({ ...acl, text: e.target.value })}
                placeholder={"access-list 101 permit tcp 10.1.1.0 0.0.0.255 host 10.1.3.10 eq 5432\naccess-list 101 deny ip any any"}
              />
              <div>
                <button className="btn btn-secondary" disabled={!sid || !acl.text.trim() || doImport.isPending} onClick={() => doImport.mutate()}>
                  Import as new snapshot version
                </button>
              </div>
              <ErrorBanner error={doImport.error} />
              {doImport.data && (
                <p>
                  <StatusChip
                    kind={doImport.data.policy_ok ? "pass" : "fail"}
                    label={`${doImport.data.rules_imported} rules imported; policy ${doImport.data.policy_ok ? "OK" : "violated"}`}
                  />
                </p>
              )}
            </div>
          </details>
        </Panel>

        <Panel title="2 · Request an opening" subtitle="Synthesize and verify a least-privilege firewall rule">
          <div className="form-grid">
            <label className="field-col">
              <span className="muted small">Source</span>
              <select aria-label="Source device" value={form.src_device} onChange={(e) => setForm({ ...form, src_device: e.target.value })}>
                <option value="">select source…</option>
                {devices.map((d) => (
                  <option key={d.id}>{d.id}</option>
                ))}
              </select>
            </label>
            <label className="field-col">
              <span className="muted small">Destination</span>
              <select aria-label="Destination device" value={form.dst_device} onChange={(e) => setForm({ ...form, dst_device: e.target.value })}>
                <option value="">select destination…</option>
                {devices.map((d) => (
                  <option key={d.id}>{d.id}</option>
                ))}
              </select>
            </label>
            <label className="field-col">
              <span className="muted small">Proto</span>
              <select aria-label="Protocol" value={form.proto} onChange={(e) => setForm({ ...form, proto: e.target.value })}>
                <option>tcp</option>
                <option>udp</option>
                <option>icmp</option>
              </select>
            </label>
            <label className="field-col">
              <span className="muted small">Port</span>
              <input aria-label="Port" inputMode="numeric" placeholder="e.g. 8443" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} />
            </label>
          </div>
          <label className="field-col" style={{ marginTop: 10 }}>
            <span className="muted small">Reason</span>
            <input aria-label="Reason" placeholder="Business justification (e.g. admin console)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </label>
          <div className="controls" style={{ marginTop: 12 }}>
            <button className="btn btn-primary" disabled={!sid || !form.src_device || !form.dst_device || submit.isPending} onClick={() => submit.mutate()}>
              Check request
            </button>
          </div>
          <ErrorBanner error={submit.error} />
        </Panel>
      </div>

      {cur && res && (
        <Panel title={`3 · Result ${cur.id}`} subtitle="Candidate rule verification & hash-bound approval">
          <div className="row" style={{ marginBottom: 10 }}>
            <StatusChip kind={KIND[res.decision] ?? "info"} label={res.decision.replace("_", " ").toUpperCase()} />
            <Badge tone="muted">status: {cur.status}</Badge>
          </div>

          <ul className="clean-list small">
            {res.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>

          {res.violations.length > 0 && (
            <div className="subblock">
              <h3>Violations</h3>
              <ul className="clean-list mono small text-bad">
                {res.violations.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          )}

          {res.change && (
            <div className="subblock">
              <h3>Candidate change (on {res.change.device})</h3>
              <DiffView lines={res.diff} />
              <p className="muted mono small" style={{ marginTop: 8 }}>
                candidate hash {res.candidate_hash?.slice(0, 16)}… approval binds to this exact candidate
              </p>
            </div>
          )}

          {cur.status === "approved" && (
            <div className="note-ok" role="status">
              Approved by {cur.approver}. New snapshot version saved as <span className="mono">{cur.new_snapshot_id}</span>.
            </div>
          )}

          <ErrorBanner error={decide.error} />

          <div className="controls">
            <label className="field-inline">
              <span className="muted small">Acting as</span>
              <select aria-label="Acting role" value={role} onChange={(e) => setRole(e.target.value as "viewer" | "approver")}>
                <option>viewer</option>
                <option>approver</option>
              </select>
            </label>
            <button className="btn btn-primary" disabled={cur.status !== "pending" || decide.isPending} onClick={() => decide.mutate(true)}>
              Approve as {role}
            </button>
            <button className="btn btn-danger" disabled={cur.status !== "pending" || decide.isPending} onClick={() => decide.mutate(false)}>
              Reject
            </button>
          </div>
        </Panel>
      )}

      <Panel title="Request history" subtitle="Previously checked snapshot opening requests">
        {!reqs.data || reqs.data.length === 0 ? (
          <EmptyState title="No requests yet" />
        ) : (
          <DataTable
            caption="Firewall requests"
            rows={reqs.data}
            columns={[
              {
                header: "Id",
                render: (r) => (
                  <button className="link mono" onClick={async () => setCur(await api.request(r.id))}>
                    {r.id}
                  </button>
                ),
              },
              {
                header: "Flow",
                render: (r) => `${r.request.src_device} → ${r.request.dst_device} ${r.request.proto}/${r.request.port ?? "any"}`,
                className: "mono",
              },
              { header: "Status", render: (r) => <StatusChip kind={KIND[r.status] ?? "info"} label={r.status} /> },
            ]}
          />
        )}
      </Panel>
    </div>
  );
}
