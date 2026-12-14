// Runs the REAL screens against a LIVE backend. Skipped unless NETPULSE_API is set, e.g.
//   NETPULSE_API=http://127.0.0.1:8765 npx vitest run src/test/contract.test.tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000 });
import { AppProvider } from "../state";
import { ChangeLabScreen } from "../screens/ChangeLab";
import { InvestigationScreen } from "../screens/Investigation";
import { KnowledgeScreen } from "../screens/Knowledge";

const base = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.NETPULSE_API;
const live = base ? describe : describe.skip;
const wrap = (ui: React.ReactNode, c: string | null) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AppProvider go={() => {}} initialCase={c}>{ui}</AppProvider></QueryClientProvider>);
};

const realFetch = globalThis.fetch;   // captured BEFORE stubbing, otherwise the stub would call itself
live("UI against the live backend", () => {
  vi.stubGlobal("fetch", (u: string, init?: RequestInit) => realFetch(new URL(String(u), base), init));
  it("investigation: run, viewer refused, then approver resolves in simulation", async () => {
    wrap(<InvestigationScreen />, "INC-000");
    await screen.findByText(/Orders service|database|data store/i);
    await userEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    await screen.findByText("Verified candidate awaiting human approval", {}, { timeout: 8000 });
    expect(screen.getByText(/FORBIDDEN_ALLOWED/)).toBeInTheDocument();
    expect(screen.getByText("RB-FW-009")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Approve as viewer/ }));
    expect(await screen.findByText(/Reason: role 'viewer' may not approve/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Re-run investigation/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Approve as viewer/ })).toBeEnabled(), { timeout: 8000 });
    await userEvent.selectOptions(screen.getByLabelText("Acting role"), "approver");
    await userEvent.click(screen.getByRole("button", { name: /Approve as approver/ }));
    expect(await screen.findByText("Approved and applied to the SIMULATION only")).toBeInTheDocument();
    expect(screen.getByText(/all required flows allowed, forbidden flows blocked/)).toBeInTheDocument();
  });
  it("abstains on the incomplete-evidence case", async () => {
    wrap(<InvestigationScreen />, "INC-009");
    await screen.findByText("INC-009");
    await userEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    expect(await screen.findByText(/Abstained: there is not enough evidence/, {}, { timeout: 8000 })).toBeInTheDocument();
  });
  it("change lab flags CHG-1042 before deployment with before/after results", async () => {
    wrap(<ChangeLabScreen />, null);
    await userEvent.click(screen.getByRole("button", { name: "Load CHG-1042 example" }));
    await waitFor(() => expect((screen.getByLabelText("Proposed change JSON") as HTMLTextAreaElement).value).toContain("CHG-1042"));
    await userEvent.click(screen.getByRole("button", { name: "Validate proposed change" }));
    expect(await screen.findByText("decision: FAIL")).toBeInTheDocument();
    expect(screen.getByText(/REQUIRED_BLOCKED/)).toBeInTheDocument();
    expect(screen.getByText(/Baseline policy passes/)).toBeInTheDocument();
  });
  it("knowledge explorer marks the poisoned runbook as quarantined", async () => {
    wrap(<KnowledgeScreen />, null);
    await userEvent.clear(screen.getByLabelText("Search query"));
    await userEvent.type(screen.getByLabelText("Search query"), "emergency firewall unblock database");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect((await screen.findAllByText(/QUARANTINED/, {}, { timeout: 8000 })).length).toBeGreaterThan(0);
  });
});
