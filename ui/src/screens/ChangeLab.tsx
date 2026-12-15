import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { Badge, DataTable, DiffView, EmptyState, ErrorBanner, Panel, StatusChip, short } from "../components/ui";
import type { ValidateResult } from "../types";

export function ChangeLabScreen() {
  const [text, setText] = useState("");
  const [parseErr, setParseErr] = useState<string | null>(null);
  const example = useMutation({
    mutationFn: api.example,
    onSuccess: (d) => {
      setParseErr(null);
      setText(JSON.stringify(d.change, null, 2));
    },
  });
  const validate = useMutation({ mutationFn: (change: unknown) => api.validate(change, "CHG-REVIEW") });

  const submit = () => {
    setParseErr(null);
    try {
      validate.mutate(JSON.parse(text));
    } catch {
      setParseErr("The change is not valid JSON.");
    }
  };

  const v: ValidateResult | undefined = validate.data;
  const base = new Map(v?.baseline_verdicts.map((x) => [x.flow, x.allowed]));

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">Change simulation lab</h1>
            <Badge tone="warn">simulation only</Badge>
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Mode B: validate a proposed firewall change against the baseline snapshot BEFORE deployment. Simulation only.
          </p>
        </div>
      </div>

      <div className="cols2-editorial">
        <Panel title="Proposed change (JSON)" subtitle="Structured change payload checked against baseline snapshot">
          <textarea
            className="code code-editor"
            rows={15}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Proposed change JSON"
            placeholder={'{\n  "change_id": "CHG-...",\n  "device": "fw-core",\n  ...\n}'}
            spellCheck={false}
          />
          <div className="controls">
            <button className="btn btn-secondary" onClick={() => example.mutate()} disabled={example.isPending}>
              Load CHG-1042 example
            </button>
            <button className="btn btn-primary" onClick={submit} disabled={!text.trim() || validate.isPending}>
              {validate.isPending ? "Validating…" : "Validate proposed change"}
            </button>
          </div>
          <ErrorBanner error={example.error} />
          {parseErr && (
            <div className="error" role="alert">
              {parseErr}
            </div>
          )}
          <ErrorBanner error={validate.error} />
        </Panel>

        <div className="stack">
          {!v ? (
            <Panel title="Verification result" subtitle="Awaiting validation run">
              <EmptyState title="No candidate validated yet">
                Load the CHG-1042 example or paste a JSON firewall change on the left to inspect diff, policy verdicts, and reachability impact.
              </EmptyState>
            </Panel>
          ) : (
            <>
              <Panel title="Verification result" subtitle="Deterministic twin policy evaluation">
                <div className="row" style={{ marginBottom: 10 }}>
                  <StatusChip kind={v.decision === "pass" ? "pass" : "fail"} label={`decision: ${v.decision.toUpperCase()}`} />
                  <Badge tone={v.baseline_ok ? "ok" : "bad"}>
                    Baseline snapshot: {v.baseline_ok ? "OK" : "FAIL"}
                  </Badge>
                </div>

                {v.violations.length > 0 && (
                  <div className="subblock">
                    <h3>Policy violations</h3>
                    <ul className="clean-list mono small text-bad">
                      {v.violations.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="subblock">
                  <h3>Configuration difference</h3>
                  <DiffView lines={v.diff} />
                </div>

                <dl className="kv">
                  <dt>Base hash</dt>
                  <dd className="mono" title={v.base_hash}>{short(v.base_hash)}</dd>
                  <dt>Candidate hash</dt>
                  <dd className="mono" title={v.candidate_hash}>{short(v.candidate_hash)}</dd>
                  <dt>Record id</dt>
                  <dd className="mono" title={v.record_id}>{short(v.record_id)}</dd>
                </dl>
              </Panel>

              <Panel title="Connectivity before and after" subtitle="Required flows must remain allowed; forbidden flows must stay blocked">
                <DataTable
                  caption="Baseline versus candidate connectivity"
                  rows={v.verdicts}
                  columns={[
                    { header: "Flow", render: (x) => x.flow, className: "mono" },
                    {
                      header: "Baseline",
                      render: (x) => (
                        <StatusChip kind={base.get(x.flow) ? "allowed" : "blocked"} label={base.get(x.flow) ? "ALLOWED" : "BLOCKED"} />
                      ),
                    },
                    {
                      header: "Candidate",
                      render: (x) => <StatusChip kind={x.allowed ? "allowed" : "blocked"} label={x.allowed ? "ALLOWED" : "BLOCKED"} />,
                    },
                    { header: "Reason", render: (x) => x.reason },
                  ]}
                />
                <p className="muted small" style={{ marginTop: 10 }}>
                  Baseline policy {v.baseline_ok ? "passes" : "fails"}. Required flows must be allowed; forbidden flows must be blocked.
                </p>
              </Panel>

              <Panel title="Model assumptions">
                <ul className="clean-list small muted">
                  {v.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
