import { useQuery } from "@tanstack/react-query";
import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ShieldAlert, ShieldCheck, Layers } from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "../api";
import { SlideDrawer } from "../components/MotionPrimitives";
import { DeviceGlyph } from "../components/NexusMark";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { TopoNode, Topology } from "../types";

interface InfraNodeData extends Record<string, unknown> {
  device: TopoNode;
  blocking: boolean;
  selected: boolean;
  simulatedHealthy: boolean;
}

function InfraNode({ data }: NodeProps<Node<InfraNodeData>>) {
  const { device, blocking, selected, simulatedHealthy } = data;
  const isBlocking = blocking && !simulatedHealthy;
  return (
    <div
      className={`nx-flow-node kind-${device.kind} ${isBlocking ? "is-blocking" : ""} ${simulatedHealthy && device.kind === "firewall" ? "is-restored" : ""} ${selected ? "is-selected" : ""}`}
    >
      <Handle type="target" position={Position.Left} className="nx-handle" />
      <div className="nx-node-head">
        <DeviceGlyph kind={device.kind} blocked={isBlocking} />
        <div className="nx-node-titles">
          <div className="nx-node-id mono">{device.id}</div>
          <div className="nx-node-kind mono">{device.kind}</div>
        </div>
        <span
          className={`nx-node-dot ${isBlocking ? "bad" : device.kind === "firewall" ? (simulatedHealthy ? "mint" : "warn") : "mint"}`}
          title={isBlocking ? "Blocking required flow" : "Operational in simulation"}
        />
      </div>
      <div className="nx-node-meta mono">
        <span>{device.ip ?? "layer-2"}</span>
        {device.zone && <span className="nx-zone-pill">{device.zone}</span>}
      </div>
      {isBlocking && <div className="nx-node-alert mono">BLOCKING REQUIRED FLOW</div>}
      {simulatedHealthy && blocking && <div className="nx-node-restored mono">SIMULATED RECOVERY</div>}
      <Handle type="source" position={Position.Right} className="nx-handle" />
    </div>
  );
}

const NODE_TYPES = { infra: InfraNode };

export function toFlow(
  t: Topology,
  selectedId: string | null = null,
  simulateAfter = false
): { nodes: Node<InfraNodeData>[]; edges: Edge[] } {
  const blockedDevices = new Set(t.required.filter((f) => !f.allowed).flatMap((f) => f.blocked_by.map((b) => b.firewall)));
  const hasBlocked = t.required.some((f) => !f.allowed);

  // Space out horizontal coordinates cleanly so nodes never crowd the Controls widget
  const nodes: Node<InfraNodeData>[] = t.nodes.map((n) => ({
    id: n.id,
    type: "infra",
    position: { x: n.x * 1.45, y: n.y * 1.35 },
    draggable: true,
    selectable: true,
    data: {
      device: n,
      blocking: blockedDevices.has(n.id),
      selected: selectedId === n.id,
      simulatedHealthy: simulateAfter,
    },
  }));

  const edges: Edge[] = t.links.map((l) => {
    const involvesBlockedFw = blockedDevices.has(l.a) || blockedDevices.has(l.b);
    const activeSimTraffic = l.up && (!hasBlocked || simulateAfter);
    const stroke = !l.up
      ? "var(--status-bad)"
      : simulateAfter && involvesBlockedFw
      ? "var(--accent-mint)"
      : involvesBlockedFw && hasBlocked
      ? "var(--status-warn)"
      : "var(--accent-violet)";

    return {
      id: `${l.a}-${l.b}`,
      source: l.a,
      target: l.b,
      type: "smoothstep",
      animated: activeSimTraffic,
      label: !l.up ? "LINK DOWN" : undefined,
      labelStyle: { fill: "var(--status-bad)", fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: "var(--bg-canvas)", fillOpacity: 0.9 },
      style: {
        stroke,
        strokeWidth: !l.up ? 2.5 : 1.8,
        strokeDasharray: !l.up ? "6 4" : undefined,
      },
    };
  });

  return { nodes, edges };
}

export function TwinScreen() {
  const { caseId, inv } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"before" | "after">("before");

  const q = useQuery({ queryKey: ["topo", caseId], queryFn: () => api.topology(caseId!), enabled: !!caseId });
  if (!caseId) {
    return (
      <EmptyState title="No incident selected">
        Pick one in the Operations Inbox to load its network snapshot on the Nexus Architecture Canvas.
      </EmptyState>
    );
  }
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;

  const t = q.data!;
  const hasVerifiedCandidate =
    inv?.case_id === caseId && (inv.status === "resolved_simulated" || inv.report.awaiting?.decision === "pass");
  const simulateAfter = hasVerifiedCandidate && viewMode === "after";

  const { nodes, edges } = useMemo(
    () => toFlow(t, selectedId, simulateAfter),
    [t, selectedId, simulateAfter]
  );

  const selectedDevice = t.nodes.find((n) => n.id === selectedId) ?? null;
  const fw = t.nodes.find((n) => n.kind === "firewall");
  const downCount = t.links.filter((l) => !l.up).length;
  const blockedCount = t.required.filter((f) => !f.allowed).length;

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">Network twin: {caseId}</h1>
            <Badge tone="warn">synthetic</Badge>
            <Badge tone="info">snapshot v{t.version}</Badge>
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            {t.note} · Click any infrastructure node to inspect interfaces, zone, and first-match ACL rules.
          </p>
        </div>

        <div className="row">
          {hasVerifiedCandidate && (
            <div className="segmented" role="group" aria-label="Simulation state toggle">
              <button
                type="button"
                className={`seg-btn ${viewMode === "before" ? "active" : ""}`}
                onClick={() => setViewMode("before")}
              >
                Before (Snapshot)
              </button>
              <button
                type="button"
                className={`seg-btn ${viewMode === "after" ? "active" : ""}`}
                onClick={() => setViewMode("after")}
              >
                After (Verified Sim)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Signature Nexus Architecture Canvas */}
      <Panel
        title="Nexus architecture canvas"
        subtitle={
          simulateAfter
            ? "Simulated post-candidate state (animated edges reflect verified flow reachability)"
            : "Current snapshot topology · animated edges denote verified up links"
        }
        actions={
          <div className="legend-row mono small">
            <span className="legend-item"><span className="legend-dot violet" /> Link up</span>
            <span className="legend-item"><span className="legend-dot mint" /> Verified / Allowed</span>
            <span className="legend-item"><span className="legend-dot warn" /> Blocking FW</span>
            <span className="legend-item"><span className="legend-dot bad" /> Link down</span>
          </div>
        }
      >
        <div
          className="flow-wrap nx-canvas"
          role="img"
          aria-label={`Topology with ${t.nodes.length} devices and ${t.links.length} links; ${downCount} link(s) down`}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            onPaneClick={() => setSelectedId(null)}
            fitView
            fitViewOptions={{ padding: 0.24 }}
            nodesConnectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--grid-dot)" />
            <Controls showInteractive={false} className="nx-flow-controls" />
          </ReactFlow>
        </div>

        <div className="canvas-foot mono small">
          <span>
            <Layers size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            {t.nodes.length} devices · {t.links.length} links · {downCount} down ·{" "}
            {simulateAfter ? "0 simulated required blocks" : `${blockedCount} required flow(s) blocked`}
          </span>
          <span className="muted">SIMULATED DIGITAL TWIN · NOT LIVE PACKET CAPTURE</span>
        </div>
      </Panel>

      <div className="cols2">
        <Panel title="Required connectivity" subtitle="Must be permitted by policy">
          <DataTable
            caption="Required flows"
            rows={t.required}
            columns={[
              { header: "Flow", render: (f) => f.name, className: "mono" },
              {
                header: "State",
                render: (f) => {
                  const allowedNow = simulateAfter ? true : f.allowed;
                  return <StatusChip kind={allowedNow ? "allowed" : "blocked"} label={allowedNow ? "ALLOWED" : "BLOCKED"} />;
                },
              },
              {
                header: "Blocked by",
                render: (f) =>
                  simulateAfter
                    ? "Resolved in candidate simulation"
                    : f.blocked_by.map((b) => `${b.firewall}: ${b.reason}`).join("; ") || (f.allowed ? "—" : f.reason),
              },
            ]}
          />
        </Panel>

        <Panel title="Forbidden connectivity" subtitle="Must remain blocked by policy">
          <DataTable
            caption="Forbidden flows"
            rows={t.forbidden}
            columns={[
              { header: "Flow", render: (f) => f.name, className: "mono" },
              {
                header: "State",
                render: (f) => (
                  <StatusChip kind={f.allowed ? "violation" : "ok"} label={f.allowed ? "ALLOWED (violation)" : "BLOCKED (good)"} />
                ),
              },
            ]}
          />
        </Panel>
      </div>

      <div className="cols2">
        <Panel title="Physical & logical links" subtitle="Text alternative to the graph">
          <DataTable
            caption="Links (text alternative to the graph)"
            rows={t.links}
            columns={[
              { header: "Link", render: (l) => `${l.a} ↔ ${l.b}`, className: "mono" },
              { header: "State", render: (l) => <StatusChip kind={l.up ? "ok" : "fail"} label={l.up ? "up" : "DOWN"} /> },
            ]}
          />
        </Panel>

        {fw && (
          <Panel title={`Firewall rules: ${fw.id}`} subtitle="First match by sequence wins; implicit deny at end">
            <DataTable
              caption="Firewall rules sorted by sequence"
              rows={[...fw.rules].sort((a, b) => a.seq - b.seq)}
              columns={[
                { header: "Seq", render: (r) => r.seq, className: "mono" },
                { header: "Action", render: (r) => <StatusChip kind={r.action === "permit" ? "ok" : "fail"} label={r.action} /> },
                { header: "Source", render: (r) => r.src, className: "mono" },
                { header: "Destination", render: (r) => r.dst, className: "mono" },
                { header: "Proto/port", render: (r) => `${r.proto}/${r.port ?? "any"}`, className: "mono" },
                { header: "Comment", render: (r) => r.comment },
              ]}
            />
          </Panel>
        )}
      </div>

      {/* Node inspection slide-out drawer */}
      <SlideDrawer
        open={Boolean(selectedDevice)}
        onClose={() => setSelectedId(null)}
        title={selectedDevice ? `${selectedDevice.id} (${selectedDevice.kind})` : ""}
        subtitle={selectedDevice ? `${selectedDevice.ip ?? "Layer-2 device"} · Zone: ${selectedDevice.zone ?? "core"}` : ""}
      >
        {selectedDevice && (
          <div className="stack">
            <div className="trust-box">
              <div className="row">
                {selectedDevice.kind === "firewall" && t.required.some((f) => !f.allowed) ? (
                  <>
                    <ShieldAlert size={16} className="bad-icon" />
                    <span>Actively blocking a required flow in snapshot v{t.version}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} className="mint-icon" />
                    <span>Connected in simulated snapshot v{t.version}</span>
                  </>
                )}
              </div>
            </div>

            <div>
              <h3>Adjacent links</h3>
              <DataTable
                caption="Device links"
                rows={t.links.filter((l) => l.a === selectedDevice.id || l.b === selectedDevice.id)}
                columns={[
                  { header: "Peer", render: (l) => (l.a === selectedDevice.id ? l.b : l.a), className: "mono" },
                  { header: "Status", render: (l) => <StatusChip kind={l.up ? "ok" : "fail"} label={l.up ? "up" : "DOWN"} /> },
                ]}
              />
            </div>

            {selectedDevice.rules.length > 0 && (
              <div>
                <h3>ACL rules ({selectedDevice.rules.length})</h3>
                <DataTable
                  caption="Selected firewall rules"
                  rows={[...selectedDevice.rules].sort((a, b) => a.seq - b.seq)}
                  columns={[
                    { header: "Seq", render: (r) => r.seq, className: "mono" },
                    { header: "Action", render: (r) => <StatusChip kind={r.action === "permit" ? "ok" : "fail"} label={r.action} /> },
                    { header: "Match", render: (r) => `${r.src} → ${r.dst} (${r.proto}/${r.port ?? "any"})`, className: "mono" },
                  ]}
                />
              </div>
            )}
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
