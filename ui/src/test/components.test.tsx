import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProblemError } from "../api";
import { DecisionPanel } from "../components/DecisionPanel";
import { DataTable, DiffView, EmptyState, ErrorBanner } from "../components/ui";
import type { Investigation } from "../types";

const XSS = '<img src=x onerror="window.__pwned=1"> <script>window.__pwned=2</script>';

describe("untrusted text is escaped", () => {
  it("DataTable renders backend text as text, never as HTML", () => {
    const { container } = render(<DataTable caption="logs" rows={[{ l: XSS }]} columns={[{ header: "Log", render: (r) => r.l }]} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/onerror/)).toBeInTheDocument();
    expect((window as unknown as Record<string, unknown>).__pwned).toBeUndefined();
  });
  it("DiffView and ErrorBanner escape too", () => {
    const { container } = render(<><DiffView lines={[`+ ${XSS}`]} /><ErrorBanner error={new ProblemError("T", XSS, "rid", 500)} /></>);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
  });
});

describe("error and empty states", () => {
  it("ErrorBanner shows title, detail and request id", () => {
    render(<ErrorBanner error={new ProblemError("Validation error", "bad field", "req-42", 422)} />);
    const a = screen.getByRole("alert");
    expect(a).toHaveTextContent("Validation error");
    expect(a).toHaveTextContent("bad field");
    expect(a).toHaveTextContent("request id: req-42");
  });
  it("ErrorBanner renders nothing without an error", () => {
    const { container } = render(<ErrorBanner error={null} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("EmptyState and empty DataTable explain themselves", () => {
    render(<><EmptyState title="Nothing here">do X</EmptyState><DataTable caption="c" rows={[]} columns={[]} empty="No rows today" /></>);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("No rows today")).toBeInTheDocument();
  });
});

describe("DiffView", () => {
  it("labels added, removed and changed lines with words, not only colour", () => {
    render(<DiffView lines={["+ fw rule 5", "- fw rule 9", "~ fw rule 10"]} />);
    expect(screen.getByText(/added:/)).toBeInTheDocument();
    expect(screen.getByText(/removed:/)).toBeInTheDocument();
    expect(screen.getByText(/changed:/)).toBeInTheDocument();
  });
  it("shows an empty state for no differences", () => {
    render(<DiffView lines={[]} />);
    expect(screen.getByText("No configuration differences")).toBeInTheDocument();
  });
});

const awaiting: Investigation = {
  id: "inv-1", case_id: "INC-000", status: "awaiting_approval",
  report: {
    status: "awaiting_approval", limitations: ["Graph connectivity + ACL first-match model only"],
    awaiting: { diff: ["~ fw-core rule 5: deny 0.0.0.0/0->10.1.3.0/24 tcp/5432 => deny 10.1.2.0/24->10.1.3.0/24 tcp/5432"], record_id: "r".repeat(64), candidate_hash: "c".repeat(64), decision: "pass" },
    rejected_alternatives: [{ change: "unsafe alternative: permit any to database", decision: "fail", violations: ["FORBIDDEN_ALLOWED: corp->db:5432"] }],
  },
};

describe("DecisionPanel", () => {
  it("shows twin verification, hash binding, rejected unsafe alternative and limitations", () => {
    render(<DecisionPanel inv={awaiting} role="approver" onRole={() => {}} onDecide={() => {}} />);
    expect(screen.getByText(/verified on twin \(deterministic check\): pass/)).toBeInTheDocument();
    expect(screen.getByText(/binds to this exact candidate hash/)).toBeInTheDocument();
    expect(screen.getByText("FORBIDDEN_ALLOWED: corp->db:5432")).toBeInTheDocument();
    expect(screen.getByText(/First match|first-match/i)).toBeInTheDocument();
  });
  it("calls onDecide(true) / onDecide(false) and warns when acting as viewer", async () => {
    const onDecide = vi.fn();
    render(<DecisionPanel inv={awaiting} role="viewer" onRole={() => {}} onDecide={onDecide} />);
    expect(screen.getByText(/viewers cannot approve/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Approve as viewer/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onDecide.mock.calls).toEqual([[true], [false]]);
  });
  it("renders the exact backend refusal reason and disables actions afterwards", () => {
    const refused: Investigation = { ...awaiting, status: "approval_refused", report: { ...awaiting.report, status: "approval_refused", approval: { status: "refused", reason: "role 'viewer' may not approve" } } };
    render(<DecisionPanel inv={refused} role="viewer" onRole={() => {}} onDecide={() => {}} />);
    expect(screen.getByRole("status", { name: "" })).toBeDefined();
    expect(screen.getByText(/Reason: role 'viewer' may not approve/)).toBeInTheDocument();
    expect(screen.getByText("Approval: refused")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Approve as viewer/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();
  });
  it("shows an abstention without action buttons enabled", () => {
    const ab: Investigation = { id: "inv-2", case_id: "INC-009", status: "abstained_insufficient_evidence", report: { status: "abstained_insufficient_evidence" } };
    render(<DecisionPanel inv={ab} role="approver" onRole={() => {}} onDecide={() => {}} />);
    expect(screen.getByText(/Abstained: there is not enough evidence/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Approve as approver/ })).toBeDisabled();
  });
  it("prompts to run an investigation when there is none", () => {
    render(<DecisionPanel inv={null} role="viewer" onRole={() => {}} onDecide={() => {}} />);
    expect(screen.getByText(/Run an investigation/)).toBeInTheDocument();
  });
});
