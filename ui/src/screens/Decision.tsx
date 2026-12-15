import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { DecisionPanel } from "../components/DecisionPanel";
import { EmptyState } from "../components/ui";
import { mergeInvestigation, useApp } from "../state";

export function DecisionScreen() {
  const { inv, setInv, role, setRole } = useApp();
  const decide = useMutation({
    mutationFn: (a: boolean) => api.decide(inv!.id, a, role),
    onSuccess: (n) => setInv(mergeInvestigation(inv, n)),
  });

  if (!inv) {
    return (
      <EmptyState title="Nothing to decide yet">
        Run an investigation first; the verified candidate appears here.
      </EmptyState>
    );
  }

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <h1 className="h1">Decision &amp; approval</h1>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            A human decides. The deterministic twin only verifies; the model never has the final word on safety.
          </p>
        </div>
      </div>
      <DecisionPanel inv={inv} role={role} onRole={setRole} onDecide={(a) => decide.mutate(a)} busy={decide.isPending} error={decide.error} />
    </div>
  );
}
