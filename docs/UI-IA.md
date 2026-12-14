# UI information architecture and user flows

Stack: React + TypeScript + Vite, TanStack Query, React Flow. Built into `src/netpulse/api/static/ui` and served at `/` by FastAPI.
A dependency-free fallback UI remains at `/legacy`.

## Workspaces (left rail; hash routes `#/inbox` ...)
| Screen | User goal | Primary action | Real endpoints |
|---|---|---|---|
| Operations inbox | Pick the next incident | open an incident | GET /cases |
| Investigation | Understand the incident, see verified candidates, decide | Run investigation | GET /cases/{id}, /topology, POST /investigations |
| Network twin | See topology, blocked flows, firewall rules | read | GET /cases/{id}/topology |
| Change lab (Mode B) | Check a proposed change before deployment | Validate proposed change | GET /examples/chg-1042, POST /changes/validate |
| Decision & approval | Approve or reject the verified candidate | Approve / Reject | POST /investigations/{id}/approval |
| Knowledge | Inspect retrieval and trust of runbooks | Search | GET /retrieval/search |
| Evaluation lab | Read measured results with caveats | read | GET /eval/results |
| Audit trail | Review every tool call and decision | read | GET /investigations/{id}/audit |

Every screen has loading (skeleton), empty, error (title, detail, request id) and, where relevant, permission states.

## Above-the-fold answers (Investigation)
What is happening (ticket) · What is affected (blocked required flows) · Evidence (log lines, citations) · Next action · Is it safe (twin check result) · What is uncertain (stated limitations).

## Flows
1. First run: Inbox -> choose incident -> Investigation shows the incident, evidence timeline, topology-derived impact.
2. Investigate: Run investigation -> ranked hypotheses with "verified on twin", citations, quarantined documents, candidate diff.
3. Reject unsafe candidate: the decision panel shows the unsafe alternative with its violated forbidden flow.
4. Approve: choose role -> Approve. A viewer is refused with the backend's exact reason; an approver resolves in simulation.
5. Validate before deployment: Change lab -> load CHG-1042 -> Validate -> FAIL with before/after connectivity.
6. Review evals: Evaluation lab, with the fixture-mode caveats always visible.

## Backend fields added for the UI (all agent-visible, redacted, never ground truth)
`GET /cases/{id}` (redacted logs, change history); `baseline_verdicts` on `/changes/validate`; `quarantined`/`flags` on search results.

## Safety rules in the UI
Backend text is rendered only through React text nodes (tested with an XSS payload). Status always uses icon + text. The role defaults to `viewer`.
The role is sent as a header: this is a demonstration of the refusal path, NOT authentication.
