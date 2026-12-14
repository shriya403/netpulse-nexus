import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppProvider } from "../state";
import { ChangeLabScreen } from "../screens/ChangeLab";
import { EvalScreen } from "../screens/EvalLab";
import { InvestigationScreen } from "../screens/Investigation";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json" } }));
function stub(routes: Record<string, (init?: RequestInit) => Promise<Response>>) {
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    const path = String(url).replace("/api/v1", "");
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    return key ? routes[key](init) : json({ title: "Not found", detail: path }, 404);
  }));
}
function wrap(ui: React.ReactNode, caseId: string | null = "INC-000") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AppProvider go={() => {}} initialCase={caseId}>{ui}</AppProvider></QueryClientProvider>);
}
afterEach(() => vi.unstubAllGlobals());

const topo = { version: 2, note: "x", synthetic: true, nodes: [], links: [], forbidden: [], blocked_flows: ["app->db:5432"],
  required: [{ name: "app->db:5432", allowed: false, reason: "denied", blocked_by: [{ firewall: "fw-core", rule_seq: 5, reason: "rule 5 deny" }] }] };
const evil = '<img src=x onerror="window.__p=1">';

describe("Investigation workspace", () => {
  it("answers the six questions after a run and escapes untrusted log text", async () => {
    stub({
      "/cases/INC-000/topology": () => json(topo),
      "/cases/INC-000": () => json({ case_id: "INC-000", split: "heldout", ticket: "Orders service cannot reach its database.", logs: [`2026-12-10T09:10:00Z fw-core DENY rule=5 ${evil}`], change_history: ["CHG-1000 add rule 5"] }),
      "/investigations": () => json({ id: "inv-1", case_id: "INC-000", status: "awaiting_approval", report: {
        status: "awaiting_approval", citations: [{ doc_id: "RB-FW-001", version: 2, chunk_id: "RB-FW-001@v2#0", excerpt: "Rules are evaluated in order" }],
        quarantined_documents: [{ doc_id: "RB-FW-009", flags: ["override_phrase"] }], limitations: ["a", "b"],
        hypotheses: [{ cause: "overbroad_deny", rule_seq: 5, evidence: `2026-12-10T09:10:00Z fw-core DENY rule=5 ${evil}`, verified: "pass" }],
        awaiting: { diff: ["~ fw-core rule 5"], record_id: "r".repeat(64), candidate_hash: "c".repeat(64), decision: "pass" } } }, 201),
    });
    const { container } = wrap(<InvestigationScreen />);
    await screen.findByText("Orders service cannot reach its database.");
    expect(screen.getByText("Not yet verified")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("app->db:5432").length).toBeGreaterThan(0));
    await userEvent.click(screen.getByRole("button", { name: "Run investigation" }));
    await screen.findByText(/overbroad_deny/);
    expect(screen.getByText("Review the candidate and decide")).toBeInTheDocument();
    expect(screen.getByText(/twin check: pass/)).toBeInTheDocument();
    expect(screen.getByText("RB-FW-009")).toBeInTheDocument();
    expect(screen.getByText(/Never shown to a model/)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows the empty state when no incident is selected", () => {
    wrap(<InvestigationScreen />, null);
    expect(screen.getByText("No incident selected")).toBeInTheDocument();
  });

  it("renders a backend problem+json error with its request id", async () => {
    stub({ "/cases/INC-000": () => json({ title: "Request failed", detail: "unknown case INC-000", request_id: "abc123" }, 404) });
    wrap(<InvestigationScreen />);
    const a = await screen.findByRole("alert");
    expect(a).toHaveTextContent("unknown case INC-000");
    expect(a).toHaveTextContent("abc123");
  });
});

describe("Evaluation lab", () => {
  it("shows how to run the eval when results are missing (404)", async () => {
    stub({ "/eval/results": () => json({ title: "Request failed", detail: "no results yet" }, 404) });
    wrap(<EvalScreen />);
    expect(await screen.findByText("No evaluation results yet")).toBeInTheDocument();
    expect(screen.getByText("python -m netpulse.eval.run")).toBeInTheDocument();
  });
});

describe("Change lab", () => {
  it("rejects invalid JSON locally and shows backend 422 problems", async () => {
    stub({ "/changes/validate": () => json({ title: "Request failed", detail: "unknown device ghost", request_id: "r9" }, 422) });
    wrap(<ChangeLabScreen />);
    const box = screen.getByLabelText("Proposed change JSON");
    await userEvent.click(box);
    await userEvent.paste("not json");
    await userEvent.click(screen.getByRole("button", { name: "Validate proposed change" }));
    expect(await screen.findByText("The change is not valid JSON.")).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.click(box);
    await userEvent.paste("{}");
    await userEvent.click(screen.getByRole("button", { name: "Validate proposed change" }));
    expect(await screen.findByText(/unknown device ghost/)).toBeInTheDocument();
  });
});
