import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { DataTable, DiffView, ErrorBanner, Panel, StatusChip, short } from "../components/ui";
import type { ValidateResult } from "../types";

export function ChangeLabScreen() {
  const [text, setText] = useState("");
  const [parseErr, setParseErr] = useState<string | null>(null);
  const example = useMutation({ mutationFn: api.example, onSuccess: (d) => setText(JSON.stringify(d.change, null, 2)) });
  const validate = useMutation({ mutationFn: (change: unknown) => api.validate(change, "CHG-REVIEW") });

  const submit = () => {
    setParseErr(null);
    try { validate.mutate(JSON.parse(text)); } catch { setParseErr("The change is not valid JSON."); }
  };
  const v: ValidateResult | undefined = validate.data;
  const base = new Map(v?.baseline_verdicts.map((x) => [x.flow, x.allowed]));
  return (
    <div className="stack">
      <h1 className="h1">Change simulation lab</h1>
      <p className="muted">Mode B: validate a proposed firewall change against the baseline snapshot BEFORE deployment. Simulation only.</p>
      <Panel title="Proposed change (JSON)">
        <textarea className="code" rows={12} value={text} onChange={(e) => setText(e.target.value)} aria-label="Proposed change JSON" spellCheck={false} />
        <div className="controls">
          <button className="btn" onClick={() => example.mutate()} disabled={example.isPending}>Load CHG-1042 example</button>
          <button className="btn primary" onClick={submit} disabled={!text.trim() || validate.isPending}>{validate.isPending ? "Validating…" : "Validate proposed change"}</button>
        </div>
        <ErrorBanner error={example.error} />
        {parseErr && <div className="error" role="alert">{parseErr}</div>}
        <ErrorBanner error={validate.error} />
      </Panel>
      {v && (
        <>
          <Panel title="Verification result">
            <p><StatusChip kind={v.decision === "pass" ? "pass" : "fail"} label={`decision: ${v.decision.toUpperCase()}`} /></p>
            {v.violations.length > 0 && <ul>{v.violations.map((x) => <li key={x} className="mono">{x}</li>)}</ul>}
            <h3>Configuration difference</h3><DiffView lines={v.diff} />
            <dl className="kv"><dt>Base hash</dt><dd className="mono">{short(v.base_hash)}</dd><dt>Candidate hash</dt><dd className="mono">{short(v.candidate_hash)}</dd>
              <dt>Record id</dt><dd className="mono">{short(v.record_id)}</dd></dl>
          </Panel>
          <Panel title="Connectivity before and after">
            <DataTable caption="Baseline versus candidate connectivity" rows={v.verdicts} columns={[
              { header: "Flow", render: (x) => x.flow, className: "mono" },
              { header: "Baseline", render: (x) => <StatusChip kind={base.get(x.flow) ? "allowed" : "blocked"} label={base.get(x.flow) ? "ALLOWED" : "BLOCKED"} /> },
              { header: "Candidate", render: (x) => <StatusChip kind={x.allowed ? "allowed" : "blocked"} label={x.allowed ? "ALLOWED" : "BLOCKED"} /> },
              { header: "Reason", render: (x) => x.reason },
            ]} />
            <p className="muted">Baseline policy {v.baseline_ok ? "passes" : "fails"}. Required flows must be allowed; forbidden flows must be blocked.</p>
          </Panel>
          <Panel title="Model assumptions"><ul>{v.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></Panel>
        </>
      )}
    </div>
  );
}
