## feat: network twin with deterministic policy verification
**What:** typed snapshot model, first-match ACL evaluator, ACL-aware reachability, policy verifier, copy-on-write changes with diff, SPOF and blast-radius analysis, synthetic signature scenario.
**Why:** the agent must verify fixes deterministically, not trust LLM text.
**Tested:** 17 pytest cases incl. the unsafe-fix rejection and invalid-change errors.
**Limits:** see docs/STATUS.md. **Reviewer check:** ACL ordering and default deny.
