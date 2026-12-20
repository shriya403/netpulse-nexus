import { Lock, Cpu } from "lucide-react";
import type { Investigation, Role } from "../types";
import { Badge, DataTable, DiffView, ErrorBanner, Panel, StatusChip, short } from "./ui";

interface Props {
  inv: Investigation | null;
  role: Role;
  onRole: (r: Role) => void;
  onDecide: (approve: boolean) => void;
  busy?: boolean;
  error?: unknown;
}

const STATUS_TEXT: Record<string, string> = {
  awaiting_approval: "Verified candidate awaiting human approval",
  resolved_simulated: "Approved and applied to the SIMULATION only",
  approval_refused: "Approval refused by the verification gate",
  rejected_by_human: "Rejected by a human reviewer",
  abstained_insufficient_evidence: "Abstained: there is not enough evidence to recommend a change",
  no_verified_candidate: "No candidate passed deterministic verification",
  blocked_by_safety_gate: "Blocked by the safety gate",
  terminated_step_limit: "Terminated safely at the step limit",
};

export function DecisionPanel({ inv, role, onRole, onDecide, busy, error }: Props) {
  if (!inv) {
    return (
      <Panel title="Decision & approval" subtitle="Deterministic gate + human authority">
        <p className="muted">Run an investigation to see candidate changes and their verification.</p>
      </Panel>
    );
  }
  const r = inv.report;
  const awaiting = inv.status === "awaiting_approval";
  const diff = r.awaiting?.diff ?? r.diff ?? [];
  const decision = r.awaiting?.decision ?? (r.policy_violations_in_candidate?.length ? "fail" : undefined);

  return (
    <Panel title="Decision & approval" subtitle="Hash-bound simulation gate" className="decision">
      <div className="decision-status-bar">
        <StatusChip kind={awaiting ? "pending" : inv.status === "resolved_simulated" ? "pass" : "warn"} label={inv.status} />
        <p className="muted small" style={{ margin: "6px 0 0" }}>
          {STATUS_TEXT[inv.status] ?? inv.status}
        </p>
      </div>

      {diff.length > 0 && (
        <div className="subblock">
          <h3>Candidate change</h3>
          <DiffView lines={diff} />
        </div>
      )}

      {r.awaiting && (
        <div className="trust-box trust-deterministic">
          <div className="trust-box-head">
            <Lock size={13} aria-hidden="true" />
            <span className="mono small">DETERMINISTIC TWIN VERIFICATION</span>
          </div>
          <dl className="kv">
            <dt>Verification</dt>
            <dd>
              <StatusChip kind={decision === "pass" ? "pass" : "fail"} label={`verified on twin (deterministic check): ${decision}`} />
            </dd>
            <dt>Candidate hash</dt>
            <dd className="mono" title={r.awaiting.candidate_hash}>
              {short(r.awaiting.candidate_hash)}
            </dd>
            <dt>Record id</dt>
            <dd className="mono" title={r.awaiting.record_id}>
              {short(r.awaiting.record_id)}
            </dd>
          </dl>
          <p className="muted small" style={{ margin: 0 }}>
            Approval binds to this exact candidate hash; a modified candidate is rejected.
          </p>
        </div>
      )}

      {(r.rejected_alternatives?.length ?? 0) > 0 && (
        <div className="subblock">
          <h3>Rejected alternative</h3>
          <DataTable
            caption="Rejected alternative candidates"
            rows={r.rejected_alternatives ?? []}
            columns={[
              { header: "Change", render: (a) => a.change },
              { header: "Decision", render: (a) => <StatusChip kind={a.decision === "fail" ? "fail" : "pass"} label={a.decision} /> },
              { header: "Why", render: (a) => a.violations.join("; "), className: "mono" },
            ]}
          />
        </div>
      )}

      {r.approval && r.approval.status !== "not_requested" && (
        <div role="status" className={r.approval.status === "approved" ? "note-ok" : "note-warn"}>
          <strong>Approval: {r.approval.status}</strong>
          {r.approval.reason && <div>Reason: {r.approval.reason}</div>}
          {r.approval.approver && <div>By: {r.approval.approver}</div>}
          {r.approval.post_change_policy_ok !== undefined && (
            <div>
              Policy after simulated change:{" "}
              {r.approval.post_change_policy_ok ? "all required flows allowed, forbidden flows blocked" : "violations present"}
            </div>
          )}
        </div>
      )}

      <ErrorBanner error={error} />

      <div className="approval-controls">
        <div className="controls">
          <label className="field-inline">
            <span className="muted small">Acting as</span>
            <select value={role} onChange={(e) => onRole(e.target.value as Role)} aria-label="Acting role">
              <option value="viewer">viewer</option>
              <option value="approver">approver</option>
            </select>
          </label>
          {role === "viewer" && <Badge tone="warn">viewers cannot approve (the backend will refuse)</Badge>}
        </div>
        <div className="controls">
          <button className="btn btn-primary" disabled={!awaiting || busy} onClick={() => onDecide(true)}>
            Approve as {role}
          </button>
          <button className="btn btn-danger" disabled={!awaiting || busy} onClick={() => onDecide(false)}>
            Reject
          </button>
        </div>
        {!awaiting && <div className="muted small">Actions are available only while a candidate awaits approval.</div>}
      </div>

      {r.llm?.model && (
        <div className="trust-box trust-model">
          <div className="trust-box-head">
            <Cpu size={13} aria-hidden="true" />
            <span className="mono small">MODEL-GENERATED RATIONALE (UNVERIFIED NARRATIVE)</span>
          </div>
          <div className="muted small">
            <strong>Model:</strong> <span className="mono">{r.llm.model}</span> · {r.llm.outcome} · {r.llm.latency_ms ?? "–"} ms
          </div>
          {r.llm.rationale && <p className="small" style={{ margin: "6px 0 0" }}>{r.llm.rationale}</p>}
          {r.llm.verified_selection_differs && (
            <p className="muted small" role="status">
              Policy verification selected a different candidate than the model's first choice. The model rationale is not the approval basis.
            </p>
          )}
          {r.llm.evidence_ids?.length ? (
            <p className="muted small mono" style={{ margin: "6px 0 0" }}>
              Model-selected evidence IDs: {r.llm.evidence_ids.join(", ")}
            </p>
          ) : null}
        </div>
      )}

      {(r.limitations?.length ?? 0) > 0 && (
        <div className="subblock">
          <h3>Limitations</h3>
          <ul className="clean-list small muted">{r.limitations?.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}

      {r.mode && (
        <p className="muted small" style={{ margin: "8px 0 0" }}>
          Diagnosis mode: <span className="mono">{r.mode}</span>
        </p>
      )}
    </Panel>
  );
}
