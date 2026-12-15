import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Circle, Network, Play } from "lucide-react";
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
  const next = !inv
    ? "Run the investigation"
    : inv.status === "awaiting_approval"
    ? "Review the candidate and decide"
    : inv.status === "resolved_simulated"
    ? "Done in simulation; review the audit trail"
    : inv.status.startsWith("abstained")
    ? "Gather more evidence"
    : "Review the status explanation";

  const cells: [string, React.ReactNode][] = [
    ["What is happening", detail?.ticket ?? "…"],
    ["What is affected", blocked.length ? blocked.join(", ") : topo ? "No required flow blocked" : "…"],
    ["Evidence", `${evidenceN} log lines${r?.citations ? `, ${r.citations.length} runbook citations` : ""}`],
    ["Next action", next],
    [
      "Is it safe?",
      decision ? (
        <StatusChip kind={decision === "pass" ? "pass" : "fail"} label={`twin check: ${decision}`} />
      ) : inv ? (
        "No verified candidate"
      ) : (
        "Not yet verified"
      ),
    ],
    ["What is uncertain", r?.limitations ? `${r.limitations.length} stated limitations; model is simplified` : "Run to see limits"],
  ];

  return (
    <div className="strip-grid" role="region" aria-label="Incident summary">
      {cells.map(([k, v]) => (
        <div key={k} className="strip-cell">
          <div className="muted small mono" style={{ marginBottom: 4 }}>{k}</div>
          <div className="strip-val">{v}</div>
        </div>
      ))}
    </div>
  );
}

/** Displays only the actual recorded investigation stages derived from server response state. */
function WorkflowPipeline({ inv, logsCount }: { inv: Investigation | null; logsCount: number }) {
  const r = inv?.report;
  const stages = [
    {
      label: "1. Evidence & Redact",
      done: logsCount > 0 || Boolean(inv),
      detail: `${logsCount} redacted logs`,
    },
    {
      label: "2. Hybrid Retrieval",
      done: Boolean(inv && (r?.citations?.length || r?.quarantined_documents?.length || inv.status)),
      detail: r?.citations ? `${r.citations.length} citations` : inv ? "0 citations" : "Pending",
    },
    {
      label: "3. Hypotheses",
      done: Boolean(inv),
      detail: r?.hypotheses ? `${r.hypotheses.length} candidate(s)` : inv?.status.startsWith("abstained") ? "Abstained" : "Pending",
    },
    {
      label: "4. Rank / LLM",
      done: Boolean(inv),
      detail: r?.llm?.model ? `${r.llm.model} (${r.llm.outcome ?? "ok"})` : r?.mode ?? "Pending",
    },
    {
      label: "5. Twin Verify",
      done: Boolean(r?.awaiting || r?.rejected_alternatives?.length || inv?.status === "resolved_simulated"),
      detail: r?.awaiting ? `twin: ${r.awaiting.decision}` : inv ? "Gate evaluated" : "Pending",
    },
    {
      label: "6. Approval",
      done: inv?.status === "resolved_simulated" || inv?.status === "rejected_by_human",
      active: inv?.status === "awaiting_approval",
      detail: inv?.status ?? "Awaiting run",
    },
  ];

  return (
    <div className="pipeline-strip" aria-label="Recorded investigation workflow stages">
      {stages.map((s) => (
        <div key={s.label} className={`pipeline-step ${s.done ? "done" : s.active ? "active" : ""}`}>
          <div className="pipeline-step-head">
            <span className="pipeline-icon" aria-hidden="true">
              {s.done ? <Check size={11} /> : <Circle size={9} />}
            </span>
            <span className="mono small">{s.label}</span>
          </div>
          <div className="muted small pipeline-detail">{s.detail}</div>
        </div>
      ))}
    </div>
  );
}

export function InvestigationScreen() {
  const { caseId, inv, setInv, role, setRole, go } = useApp();
  const detail = useQuery({ queryKey: ["case", caseId], queryFn: () => api.caseDetail(caseId!), enabled: !!caseId });
  const topo = useQuery({ queryKey: ["topo", caseId], queryFn: () => api.topology(caseId!), enabled: !!caseId });
  const run = useMutation({ mutationFn: () => api.investigate(caseId!), onSuccess: (i) => setInv(i) });
  const decide = useMutation({
    mutationFn: (approve: boolean) => api.decide(inv!.id, approve, role),
    onSuccess: (next) => setInv(mergeInvestigation(inv, next)),
  });

  if (!caseId) {
    return (
      <EmptyState title="No incident selected">
        Pick one in the Operations Inbox to open the investigation studio.
      </EmptyState>
    );
  }
  if (detail.isLoading) return <Skeleton lines={6} />;
  if (detail.error) return <ErrorBanner error={detail.error} />;

  const hyps = inv?.report.hypotheses ?? [];
  const supporting = new Set(hyps.map((h) => h.evidence));
  const logs = [...(detail.data?.logs ?? [])].sort();

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">{caseId}</h1>
            <Badge tone="muted">{detail.data?.split ?? "case"}</Badge>
            {inv && <span className="muted mono small">{inv.id}</span>}
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            AI investigation studio · Grounded retrieval, hypothesis ranking, and deterministic twin verification
          </p>
        </div>

        <div className="row">
          <button className="btn btn-secondary" onClick={() => go("twin")}>
            <Network size={14} /> View twin
          </button>
          <button className="btn btn-primary" onClick={() => run.mutate()} disabled={run.isPending}>
            <Play size={14} /> {run.isPending ? "Investigating…" : inv ? "Re-run investigation" : "Run investigation"}
          </button>
        </div>
      </div>

      <ErrorBanner error={run.error} />
      <AnswerStrip detail={detail.data} topo={topo.data} inv={inv} />
      <WorkflowPipeline inv={inv} logsCount={logs.length} />

      <div className="cols">
        <Panel title="Incident & evidence" subtitle="Redacted logs and change window history">
          <h3>Evidence timeline (redacted)</h3>
          {logs.length === 0 ? (
            <EmptyState title="No log evidence">The ticket has no usable logs. The system should abstain.</EmptyState>
          ) : (
            <ol className="timeline">
              {logs.map((l) => (
                <li key={l} className={supporting.has(l) ? "tl-hit" : ""}>
                  <div className="mono small timeline-log">{l}</div>
                  {supporting.has(l) && <Badge tone="info">supports a hypothesis</Badge>}
                </li>
              ))}
            </ol>
          )}
          <h3>Change history</h3>
          <ul className="clean-list mono small">
            {detail.data?.change_history.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Panel>

        <Panel title="Ranked hypotheses" subtitle="Twin-verified root causes & runbook evidence">
          {!inv ? (
            <p className="muted">No investigation yet. Hypotheses are listed after you run one.</p>
          ) : hyps.length === 0 ? (
            <EmptyState title="No hypotheses">
              {inv.status.startsWith("abstained") ? "The system abstained: insufficient evidence." : "Nothing to rank."}
            </EmptyState>
          ) : (
            <DataTable
              caption="Root-cause hypotheses ranked, with deterministic verification result"
              rows={hyps.map((h, i) => ({ ...h, rank: i + 1 }))}
              columns={[
                { header: "#", render: (h) => h.rank, className: "mono" },
                {
                  header: "Cause",
                  render: (h) => (
                    <>
                      {h.cause}
                      {h.rule_seq !== null ? ` (rule ${h.rule_seq})` : ""}
                    </>
                  ),
                },
                {
                  header: "Verified on twin",
                  render: (h) =>
                    h.verified ? (
                      <StatusChip kind={h.verified === "pass" ? "pass" : "fail"} label={h.verified} />
                    ) : (
                      <StatusChip kind="info" label="not verifiable" />
                    ),
                },
                { header: "Evidence", render: (h) => h.evidence, className: "mono wrap-anywhere" },
              ]}
            />
          )}

          {(inv?.report.citations?.length ?? 0) > 0 && (
            <div className="subblock">
              <h3>Runbook citations (current versions)</h3>
              <DataTable
                caption="Runbook citations"
                rows={inv!.report.citations!}
                columns={[
                  { header: "Doc", render: (c) => `${c.doc_id} v${c.version}`, className: "mono nowrap" },
                  { header: "Chunk", render: (c) => c.chunk_id, className: "mono nowrap" },
                  { header: "Excerpt", render: (c) => c.excerpt },
                ]}
              />
            </div>
          )}

          {(inv?.report.quarantined_documents?.length ?? 0) > 0 && (
            <div className="subblock">
              <h3>Quarantined untrusted documents</h3>
              <p className="muted small">Never shown to a model and never cited.</p>
              <div className="quarantine-list">
                {[...new Map(inv!.report.quarantined_documents!.map((q) => [q.doc_id, q])).values()].map((q) => (
                  <div key={q.doc_id} className="quarantine-row">
                    <span className="mono">{q.doc_id}</span>
                    <div className="flag-wrap">
                      {q.flags.map((f) => (
                        <Badge key={f} tone="warn">{f}</Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>

        <DecisionPanel
          inv={inv}
          role={role}
          onRole={setRole}
          onDecide={(a) => decide.mutate(a)}
          busy={decide.isPending}
          error={decide.error}
        />
      </div>
    </div>
  );
}
