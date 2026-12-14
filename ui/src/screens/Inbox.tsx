import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, ErrorBanner, Skeleton } from "../components/ui";
import { useApp } from "../state";

export function InboxScreen() {
  const { caseId, setCaseId, go } = useApp();
  const [split, setSplit] = useState("all");
  const q = useQuery({ queryKey: ["cases"], queryFn: api.cases });
  if (q.isLoading) return <Skeleton lines={8} />;
  if (q.error) return <ErrorBanner error={q.error} />;
  const rows = (q.data ?? []).filter((c) => split === "all" || c.split === split);
  return (
    <div className="stack">
      <div className="row"><h1 className="h1">Operations inbox</h1>
        <label>Split <select value={split} onChange={(e) => setSplit(e.target.value)} aria-label="Filter by split"><option>all</option><option>dev</option><option>heldout</option></select></label>
        <span className="muted">{rows.length} synthetic incidents</span></div>
      <DataTable caption="Incident queue" rows={rows} empty="No incidents in this filter" rowClass={(c) => (c.case_id === caseId ? "selected" : "")} columns={[
        { header: "Incident", render: (c) => <button className="link mono" onClick={() => { setCaseId(c.case_id); go("investigation"); }}>{c.case_id}</button> },
        { header: "Split", render: (c) => <Badge tone="muted">{c.split}</Badge> },
        { header: "Ticket", render: (c) => c.ticket },
      ]} />
    </div>
  );
}
