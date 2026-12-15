import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { AuditEvent } from "../types";

const detail = (e: AuditEvent) =>
  e.outcome ?? (e.approve !== undefined ? `approve=${e.approve} role=${e.role} -> ${e.outcome ?? ""}` : e.event ?? "");

export function AuditScreen() {
  const { inv } = useApp();
  const q = useQuery({ queryKey: ["audit", inv?.id, inv?.status], queryFn: () => api.audit(inv!.id), enabled: !!inv });

  if (!inv) {
    return (
      <EmptyState title="No investigation yet">
        Run an investigation to see its tamper-evident chronological audit trail.
      </EmptyState>
    );
  }
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;

  const events = q.data ?? [];

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">Audit trail</h1>
            <Badge tone="info">{events.length} events</Badge>
            <span className="mono muted small">{inv.id}</span>
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Chronological log of agent node execution, tool calls, policy rejections, and human approval decisions.
          </p>
        </div>
      </div>

      <Panel title="Chronological audit events" subtitle={`Recorded for ${inv.case_id}`}>
        <DataTable
          caption="Chronological audit events"
          rows={events}
          rowClass={(e) => (String(e.outcome ?? "").startsWith("REJECTED") ? "row-bad" : "")}
          columns={[
            { header: "Time", render: (e) => new Date(e.ts * 1000).toISOString().slice(11, 23), className: "mono nowrap" },
            { header: "Node / event", render: (e) => e.node ?? e.event ?? "", className: "mono" },
            { header: "Tool", render: (e) => e.tool || "—", className: "mono muted" },
            {
              header: "Outcome",
              render: (e) =>
                String(e.outcome ?? "").startsWith("REJECTED") ? (
                  <StatusChip kind="fail" label={String(e.outcome)} />
                ) : (
                  <span className="mono small">{detail(e)}</span>
                ),
            },
          ]}
        />
      </Panel>
    </div>
  );
}
