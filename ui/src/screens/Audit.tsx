import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { DataTable, EmptyState, ErrorBanner, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../state";
import type { AuditEvent } from "../types";

const detail = (e: AuditEvent) => e.outcome ?? (e.approve !== undefined ? `approve=${e.approve} role=${e.role} -> ${e.outcome ?? ""}` : e.event ?? "");

export function AuditScreen() {
  const { inv } = useApp();
  const q = useQuery({ queryKey: ["audit", inv?.id, inv?.status], queryFn: () => api.audit(inv!.id), enabled: !!inv });
  if (!inv) return <EmptyState title="No investigation yet">Run an investigation to see its audit trail.</EmptyState>;
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;
  return (
    <div className="stack">
      <h1 className="h1">Audit trail <span className="mono muted">{inv.id}</span></h1>
      <DataTable caption="Chronological audit events" rows={q.data ?? []} rowClass={(e) => (String(e.outcome ?? "").startsWith("REJECTED") ? "row-bad" : "")} columns={[
        { header: "Time", render: (e) => new Date(e.ts * 1000).toISOString().slice(11, 23), className: "mono" },
        { header: "Node / event", render: (e) => e.node ?? e.event ?? "", className: "mono" },
        { header: "Tool", render: (e) => e.tool ?? "", className: "mono" },
        { header: "Outcome", render: (e) => String(e.outcome ?? "").startsWith("REJECTED") ? <StatusChip kind="fail" label={String(e.outcome)} /> : detail(e) },
      ]} />
    </div>
  );
}
