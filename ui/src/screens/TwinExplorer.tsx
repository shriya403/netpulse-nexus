import { useQuery } from "@tanstack/react-query";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { api } from "../api";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { Topology } from "../types";

export function toFlow(t: Topology): { nodes: Node[]; edges: Edge[] } {
  const blockedDevices = new Set(t.required.filter((f) => !f.allowed).flatMap((f) => f.blocked_by.map((b) => b.firewall)));
  const nodes: Node[] = t.nodes.map((n) => ({
    id: n.id, position: { x: n.x, y: n.y }, draggable: false, selectable: false,
    data: { label: `${n.id} · ${n.kind}${n.ip ? ` · ${n.ip}` : ""}${blockedDevices.has(n.id) ? " · BLOCKING" : ""}` },
    className: `flow-node flow-${n.kind}${blockedDevices.has(n.id) ? " flow-blocking" : ""}`,
  }));
  const edges: Edge[] = t.links.map((l) => ({
    id: `${l.a}-${l.b}`, source: l.a, target: l.b, label: l.up ? undefined : "DOWN",
    style: l.up ? { stroke: "#5b7aa6", strokeWidth: 2 } : { stroke: "#ff8a8a", strokeWidth: 3, strokeDasharray: "6 4" },
  }));
  return { nodes, edges };
}

export function TwinScreen() {
  const { caseId } = useApp();
  const q = useQuery({ queryKey: ["topo", caseId], queryFn: () => api.topology(caseId!), enabled: !!caseId });
  if (!caseId) return <EmptyState title="No incident selected">Pick one in the Operations Inbox to load its network snapshot.</EmptyState>;
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;
  const t = q.data!;
  const { nodes, edges } = toFlow(t);
  const fw = t.nodes.find((n) => n.kind === "firewall");
  return (
    <div className="stack">
      <div className="row"><h1 className="h1">Network twin: {caseId}</h1><Badge tone="warn">synthetic</Badge>
        <span className="muted">snapshot v{t.version} · {t.note}</span></div>
      <Panel title="Topology" label="Network topology graph">
        <div className="flow-wrap" role="img" aria-label={`Topology with ${t.nodes.length} devices and ${t.links.length} links; ${t.links.filter((l) => !l.up).length} link(s) down`}>
          <ReactFlow nodes={nodes} edges={edges} fitView nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} proOptions={{ hideAttribution: true }}>
            <Background /><Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <DataTable caption="Links (text alternative to the graph)" rows={t.links} columns={[
          { header: "Link", render: (l) => `${l.a} ↔ ${l.b}`, className: "mono" },
          { header: "State", render: (l) => <StatusChip kind={l.up ? "ok" : "fail"} label={l.up ? "up" : "DOWN"} /> },
        ]} />
      </Panel>
      <div className="cols2">
        <Panel title="Required connectivity">
          <DataTable caption="Required flows" rows={t.required} columns={[
            { header: "Flow", render: (f) => f.name, className: "mono" },
            { header: "State", render: (f) => <StatusChip kind={f.allowed ? "allowed" : "blocked"} label={f.allowed ? "ALLOWED" : "BLOCKED"} /> },
            { header: "Blocked by", render: (f) => f.blocked_by.map((b) => `${b.firewall}: ${b.reason}`).join("; ") || (f.allowed ? "" : f.reason) },
          ]} />
        </Panel>
        <Panel title="Forbidden connectivity">
          <DataTable caption="Forbidden flows" rows={t.forbidden} columns={[
            { header: "Flow", render: (f) => f.name, className: "mono" },
            { header: "State", render: (f) => <StatusChip kind={f.allowed ? "violation" : "ok"} label={f.allowed ? "ALLOWED (violation)" : "BLOCKED (good)"} /> },
          ]} />
        </Panel>
      </div>
      {fw && (
        <Panel title={`Firewall rules: ${fw.id}`}>
          <p className="muted">First match by sequence wins; traffic matching no rule is denied by default.</p>
          <DataTable caption="Firewall rules sorted by sequence" rows={[...fw.rules].sort((a, b) => a.seq - b.seq)} columns={[
            { header: "Seq", render: (r) => r.seq }, { header: "Action", render: (r) => <StatusChip kind={r.action === "permit" ? "ok" : "fail"} label={r.action} /> },
            { header: "Source", render: (r) => r.src, className: "mono" }, { header: "Destination", render: (r) => r.dst, className: "mono" },
            { header: "Proto/port", render: (r) => `${r.proto}/${r.port ?? "any"}`, className: "mono" }, { header: "Comment", render: (r) => r.comment },
          ]} />
        </Panel>
      )}
    </div>
  );
}
