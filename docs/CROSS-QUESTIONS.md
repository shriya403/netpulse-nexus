# 50 cross-questions from the actual code (answer in your own words; hints in brackets)

## Network twin
1. Why does ACL order matter, and what decides when nothing matches? [first match by seq; implicit default deny; `acl.py`]
2. Does `check_flow` simulate routing? [No: graph paths + ACLs only; list what's missing]
3. Why enumerate paths instead of just checking connectivity? [a flow needs a path where every firewall permits]
4. What bounds path enumeration and why? [`MAX_PATH_LEN=10`; combinatorial blowup]
5. Why are required AND forbidden flows both checked? [a fix can restore service by opening too much]
6. What is an articulation point and why is `fw-core` one? [Tarjan, O(V+E); removing it disconnects zones]
7. Why does `apply_change` deep-copy? [candidate must not mutate baseline; versions increment]
8. How would you add stateful return traffic? [track connections; reverse flow check]
9. What breaks if two rules share a seq? [validator rejects duplicate seq]
10. How is blast radius computed and is it a prediction? [before/after reachability; deterministic, not forecasting]

## Verification record
11. What exactly does the approval bind to? [`candidate_hash` of snapshot content]
12. Why exclude version and note from the hash? [metadata edits shouldn't invalidate; rule changes must]
13. What is `record_id` for and what can it not stop? [tamper detection; not a signature, attacker can recompute]
14. Why re-verify policy inside `approve`? [defence in depth; state may differ]
15. Why raise exceptions instead of returning False? [fail closed; callers can't ignore]
16. Walk through `StaleCandidateError`. [candidate modified after verification → hash mismatch]
17. How would you make approvals non-repudiable? [sign with key, store approver identity, append-only log]

## Retrieval / RAG
18. Why heading-aware chunking here? [sections are self-contained Symptom/Diagnosis/Resolution]
19. Explain the BM25 formula terms k1 and b. [tf saturation; length normalisation]
20. Why RRF instead of score averaging? [rank-based; no score calibration]
21. What is the RRF constant 60 for? [dampens top-rank dominance; tune and measure]
22. What is the "dense" retriever really? [LSA = TF-IDF + SVD; not neural; why (sandbox)]
23. In your results hybrid did not beat BM25. Why, and does it generalise? [tiny corpus, lexical overlap, same author; no]
24. What did the version filter change in your eval? [almost nothing; explain why it still matters for stale docs]
25. What does the topology filter do and what is its risk? [drops chunks whose tags don't match device kinds on path; can drop a useful doc]
26. Why dedupe to document level before metrics? [relevance labels are per doc]
27. Define Recall@5, Precision@5, MRR, nDCG. [and why precision@5 is capped at 0.4 with 2 relevant docs]
28. How would you test a reranker properly? [ablation on the same held-out set]
29. How do you detect retrieval leakage in eval? [queries/labels separate; author overlap is a limitation]

## Agent / LangGraph
30. Why six nodes and not more agents? [state, recovery, observability > agent count]
31. What is in the typed `State` and what is deliberately NOT? [plain data; runtime objects live in ctx]
32. How does the approval interrupt work and resume? [`interrupt()` + checkpointer + `Command(resume=...)`]
33. What happens when evidence is insufficient? [no hypotheses → report(abstained)]
34. How is the step budget enforced? [`MAX_STEPS` checked in conditional edges]
35. The diagnoser is not an LLM. What would change with one? [same interface; add schema validation, retries, circuit breaker; re-run eval]
36. Why does retrieval not influence the diagnosis today? [honest limit: citations only]
37. What does the naive baseline do and why is it a weak baseline? [most-recent-event; decoys planted]
38. Why is the 1.0 Top-1 not a claim of accuracy? [deterministic rules for known fault types]

## Security
39. Explain the three injection layers. [detect/quarantine, spotlight, code-enforced capabilities]
40. Why document-level quarantine? [eval showed per-chunk scanning leaked 22/27; benign chunks of a poisoned doc]
41. How can an attacker bypass the regex detector? [paraphrase, other languages, encodings; why layer 3 matters]
42. How do node capabilities stop an injected "call apply"? [retrieve node has no `apply_simulated_change`]
43. What does `apply_simulated_change` require? [approved record + candidate hash match]
44. Why are IPs not redacted but emails are? [network data vs personal data]
45. What does regex PII redaction miss? [names, free text; Presidio]

## Engineering
46. Why SQLite and not Postgres here? [sandbox/time; Postgres planned; what changes]
47. What happens to a pending approval after a restart? [lost in memory; 409; how to persist with a Postgres checkpointer]
48. How does idempotency work in the API? [`Idempotency-Key` + case unique; returns stored run]
49. What is `X-Role` and why is it not authentication? [header trust; need SSO/JWT]
50. What would you harden first for production, and what did you NOT verify? [auth, signing, real LLM eval, Postgres, Docker/CI not executed here]

## Real-workflow additions
51. Which ACL syntax does the importer support and why does it refuse the rest? [subset; wrong parse = wrong verdict; line numbers]
52. How does the request checker choose where to insert the permit? [before the blocking deny; append for default deny; needs_review if no free seq]
53. Why /32 host-to-host and one port? [least privilege]
54. Why can a request that restores service still FAIL? [it opens a forbidden path]
55. Why does a viewer's approval attempt return 403 but keep the request pending, while a stale record marks it refused? [permission vs integrity]
56. How is the approval re-checked after a restart? [stored record + recomputed candidate hash]
57. Why version-aware ingestion, and what does "superseded" do? [filtered from investigations]
58. What would you need before pointing this at a real firewall change process? [see ROADMAP: parsers, auth, signing, Postgres, LLM eval, pilot]
