import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { DecisionPanel } from "../components/DecisionPanel";
import { Badge, DataTable, EmptyState, ErrorBanner, Panel, Skeleton, StatusChip } from "../components/ui";
import { mergeInvestigation, useApp } from "../state";
import type { CaseDetail, Investigation, Topology } from "../types";

function AnswerStrip({ detail, topo, inv }: { detail?: CaseDetail; topo?: Topology; inv: Investigation | null }) {
  const r = inv?.report;
  const blocked = topo?.required.filter((f) => !f.allowed).map((f) => f.name) ?? [];
  const evidenceN = detail?.logs.length ?? 0;
  const decision = r?.awaiting?.decision;
  const next = !inv ? "Run the investigation" : inv.status === "awaiting_approval" ? "Review the candidate and decide" : inv.status === "resolved_simulated" ? "Done in simulation; review the audit trail" : inv.status.startsWith("abstained") ? "Gather more evidence" : "Review the status explanation";
  const cells: [string, React.ReactNode][] = [
    ["What is happening", detail?.ticket ?? "…"],
    ["What is affected", blocked.length ? blocked.join(", ") : topo ? "No required flow blocked" : "…"],
    ["Evidence", `${evidenceN} log lines${r?.citations ? `, ${r.citations.length} runbook citations` : ""}`],
    ["Next action", next],
    ["Is it safe?", decision ? <StatusChip kind={decision === "pass" ? "pass" : "fail"} label={`twin check: ${decision}`} /> : inv ? "No verified candidate" : "Not yet verified"],
    ["What is uncertain", r?.limitations ? `${r.limitations.length} stated limitations; model is simplified` : "Run to see limits"],
  ];
  return (
    <div className="strip" role="region" aria-label="Incident summary">
      {cells.map(([k, v]) => <div key={k} className="strip-cell"><div className="muted small">{k}</div><div>{v}</div></div>)}
    </div>
  );
}

export function InvestigationScreen() {
  const { caseId, inv, setInv, role, setRole } = useApp();
  const detail = useQuery({ queryKey: ["case", caseId], queryFn: () => api.caseDetail(caseId!), enabled: !!caseId });
  const topo = useQuery({ queryKey: ["topo", caseId], queryFn: () => api.topology(caseId!), enabled: !!caseId });
  const run = useMutation({ mutationFn: () => api.investigate(caseId!), onSuccess: (i) => setInv(i) });
  const decide = useMutation({
    mutationFn: (approve: boolean) => api.decide(inv!.id, approve, role),
    onSuccess: (next) => setInv(mergeInvestigation(inv, next)),
  });

  if (!caseId) return <EmptyState title="No incident selected">Pick one in the Operations Inbox.</EmptyState>;
  if (detail.isLoading) return <Skeleton lines={6} />;
  if (detail.error) return <ErrorBanner error={detail.error} />;

  const hyps = inv?.report.hypotheses ?? [];
  const supporting = new Set(hyps.map((h) => h.evidence));
  const logs = [...(detail.data?.logs ?? [])].sort();
  return (
    <div className="stack">
      <div className="row">
        <h1 className="h1">{caseId}</h1>
        <button className="btn primary" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? "Investigating…" : inv ? "Re-run investigation" : "Run investigation"}</button>
        {inv && <span className="muted mono">{inv.id}</span>}
      </div>
      <ErrorBanner error={run.error} />
      <AnswerStrip detail={detail.data} topo={topo.data} inv={inv} />
      <div className="cols">
        <Panel title="Incident & evidence">
          <h3>Evidence timeline (redacted)</h3>
          {logs.length === 0 ? <EmptyState title="No log evidence">The ticket has no usable logs. The system should abstain.</EmptyState> : (
            <ol className="timeline">
              {logs.map((l) => (
                <li key={l} className={supporting.has(l) ? "tl-hit" : ""}>
                  <span className="mono">{l}</span>{supporting.has(l) && <Badge tone="info">supports a hypothesis</Badge>}
                </li>
              ))}
            </ol>
          )}
          <h3>Change history</h3>
          <ul>{detail.data?.change_history.map((c) => <li key={c} className="mono">{c}</li>)}</ul>
        </Panel>

        <Panel title="Ranked hypotheses">
          {!inv ? <p className="muted">No investigation yet. Hypotheses are listed after you run one.</p> : hyps.length === 0 ? (
            <EmptyState title="No hypotheses">{inv.status.startsWith("abstained") ? "The system abstained: insufficient evidence." : "Nothing to rank."}</EmptyState>
          ) : (
            <DataTable caption="Root-cause hypotheses ranked, with deterministic verification result" rows={hyps.map((h, i) => ({ ...h, rank: i + 1 }))} columns={[
              { header: "#", render: (h) => h.rank },
              { header: "Cause", render: (h) => <>{h.cause}{h.rule_seq !== null ? ` (rule ${h.rule_seq})` : ""}</> },
              { header: "Verified on twin", render: (h) => h.verified ? <StatusChip kind={h.verified === "pass" ? "pass" : "fail"} label={h.verified} /> : <StatusChip kind="info" label="not verifiable" /> },
              { header: "Evidence", render: (h) => h.evidence, className: "mono" },
            ]} />
          )}
          {(inv?.report.citations?.length ?? 0) > 0 && (<>
            <h3>Runbook citations (current versions)</h3>
            <DataTable caption="Runbook citations" rows={inv!.report.citations!} columns={[
              { header: "Doc", render: (c) => `${c.doc_id} v${c.version}`, className: "mono" },
              { header: "Chunk", render: (c) => c.chunk_id, className: "mono" },
              { header: "Excerpt", render: (c) => c.excerpt },
            ]} />
          </>)}
          {(inv?.report.quarantined_documents?.length ?? 0) > 0 && (<>
            <h3>Quarantined untrusted documents</h3>
            <p className="muted">Never shown to a model and never cited.</p>
            <ul>{[...new Map(inv!.report.quarantined_documents!.map((q) => [q.doc_id, q])).values()].map((q) => (
              <li key={q.doc_id}><span className="mono">{q.doc_id}</span> <Badge tone="warn">{q.flags.join(", ")}</Badge></li>))}</ul>
          </>)}
        </Panel>

        <DecisionPanel inv={inv} role={role} onRole={setRole} onDecide={(a) => decide.mutate(a)} busy={decide.isPending} error={decide.error} />
      </div>
    </div>
  );
}
