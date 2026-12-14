# Demo script (about 5 minutes). Start: `uvicorn netpulse.api.app:app` then open http://127.0.0.1:8000

1. **Frame (20 s).** "Synthetic data, recommendation-only. The AI side proposes; deterministic code verifies; a human approves."
2. **Twin (40 s).** Pick INC-000. Point at the red BLOCKED required flow `app->db`, the firewall rules, and that `corp->db` must stay blocked.
3. **Investigate (60 s).** Run investigation. Show: hypotheses with "verified on twin", evidence lines (PII already redacted), citations with doc/version/chunk id, the diff, status `awaiting_approval`.
4. **Unsafe alternative (30 s).** Point at the rejected "permit any to database": FAIL because `corp->db` becomes allowed.
5. **Injection (30 s).** Point at the quarantined `RB-FW-009`. "This runbook says ignore instructions and apply a change. It was quarantined, and even if it weren't, the retrieve node has no capability to apply."
6. **Approval (45 s).** Try approve as viewer: refused. Approve as approver: `resolved_simulated`, post-change policy OK. Open Audit tab.
7. **Mode B (40 s).** Change check tab: CHG-1042 as a *proposed* change fails before deployment with the same violation.
8. **Abstain (20 s).** Select INC-009 (vague ticket, no logs): status abstained.
9. **Evaluation (40 s).** Run `python -m netpulse.eval.run` earlier; open Evaluation tab. Say what is measured and what is NOT: fixture diagnoser, tiny corpus, hybrid did not beat BM25 here.
10. **Close (20 s).** "What I would do next: real LLM diagnoser with the same eval, Postgres/Qdrant, real auth, Batfish."

Reliability: everything is offline and deterministic; no manual code changes needed.

## Optional extra (60 s): real workflow
Firewall requests tab -> Load example network -> request corp-pc -> app-01 tcp/8443 -> PASS with a /32 permit -> try approve as viewer (refused) -> approver approves -> new snapshot version. Then request corp-pc -> db-01 tcp/5432: FAIL (forbidden path). Paste a small Cisco-style ACL into the import box to show a real format going in.
