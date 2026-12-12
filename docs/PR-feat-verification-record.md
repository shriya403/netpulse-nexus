## feat: verification record bound to the exact candidate
**What:** `create_record` simulates a change and stores hashes, diff, policy report and assumptions; `approve` fails closed on wrong role, tampered record, stale candidate or failed policy re-check.
**Why:** approval must apply to the exact configuration that was verified.
**Tested:** 8 new pytest cases (25 total), including forged-decision and preventive Mode B on CHG-1042.
**Limits:** role check is a string allowlist, not real auth; audit is an in-record tuple, not persisted.
