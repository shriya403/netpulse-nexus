export interface CaseRow { case_id: string; split: string; ticket: string }
export interface CaseDetail extends CaseRow { logs: string[]; change_history: string[] }
export interface Rule { seq: number; action: string; src: string; dst: string; proto: string; port: number | null; comment: string }
export interface TopoNode { id: string; kind: string; zone: string | null; ip: string | null; x: number; y: number; rules: Rule[] }
export interface TopoLink { a: string; b: string; up: boolean }
export interface BlockedBy { firewall: string; rule_seq: number | null; reason: string }
export interface RequiredFlow { name: string; allowed: boolean; reason: string; blocked_by: BlockedBy[] }
export interface ForbiddenFlow { name: string; allowed: boolean }
export interface Topology {
  version: number; note: string; synthetic: boolean; nodes: TopoNode[]; links: TopoLink[];
  required: RequiredFlow[]; forbidden: ForbiddenFlow[]; blocked_flows: string[];
}
export interface Hypothesis { cause: string; rule_seq: number | null; evidence: string; verified?: string | null }
export interface Citation { doc_id: string; version: number; chunk_id: string; excerpt: string }
export interface Quarantined { doc_id: string; flags: string[] }
export interface Alternative { change: string; decision: string; violations: string[] }
export interface Awaiting { diff: string[]; record_id: string; candidate_hash: string; decision: string }
export interface Approval { status: string; approver?: string; reason?: string; post_change_policy_ok?: boolean }
export interface Report {
  status: string; hypotheses?: Hypothesis[]; chosen?: { cause: string; rule_seq: number | null } | null;
  citations?: Citation[]; quarantined_documents?: Quarantined[]; rejected_alternatives?: Alternative[];
  awaiting?: Awaiting; root_cause?: { cause: string; rule_seq: number | null; detail: string } | null;
  diff?: string[]; approval?: Approval; uncertainty?: string; limitations?: string[]; mode?: string;
  llm?: {model?: string; outcome?: string; rationale?: string; evidence_ids?: string[]; latency_ms?: number; prompt_tokens?: number; output_tokens?: number; model_top_hypothesis?: {cause: string; rule_seq: number | null}; verified_selection_differs?: boolean; rationale_verified?: boolean};
  policy_violations_in_candidate?: string[]; evidence?: string[];
}
export interface Investigation { id: string; case_id: string; status: string; report: Report }
export interface AuditEvent { ts: number; node?: string; tool?: string; outcome?: string; event?: string; approve?: boolean; role?: string; approver?: string }
export interface Verdict { flow: string; allowed: boolean; reason: string }
export interface ValidateResult {
  decision: string; violations: string[]; diff: string[]; baseline_ok: boolean; baseline_verdicts: Verdict[];
  base_hash: string; candidate_hash: string; record_id: string; assumptions: string[]; verdicts: Verdict[];
}
export interface SearchResult {
  chunk_id: string; doc_id: string; version: number; status: string; section: string; score: number;
  excerpt: string; quarantined: boolean; flags: string[];
}
export interface SearchResponse { mode: string; embedding_model: string; results: SearchResult[] }
export interface Metrics { n: number; recall: number; precision: number; mrr: number; ndcg: number }
export interface RcaRow { n: number; top1: number; top1_ci95: [number, number]; top3: number; abstain_correct: string; false_abstentions: number }
export interface EvalResults {
  mode: string; cases: number; chunks: number; embedding_model: string; k: number;
  retrieval: Record<string, Record<string, Metrics>>;
  rca: Record<string, Record<string, RcaRow>>;
  safety: Record<string, number>;
  latency: { runs: number; p50_ms: number; p95_ms: number };
}
export type Role = "viewer" | "approver";

export interface SnapshotSummary { id: string; name: string; parent: string | null; version: number; devices: number }
export interface SnapshotDevice { id: string; kind: string; ip: string | null }
export interface SnapshotDetail { id: string; name: string; snapshot: { version: number; devices: SnapshotDevice[] }; policy_ok: boolean; violations: string[] }
export interface ImportResult { id: string; name: string; rules_imported?: number; policy_ok: boolean; violations: string[] }
export interface AccessResult {
  decision: "already_permitted" | "pass" | "fail" | "needs_review";
  before: { allowed: boolean; reason: string; path?: string[] | null };
  change: { device: string; note: string; rule: { seq: number; action: string; src: string; dst: string; proto: string; port: number | null } } | null;
  diff: string[]; violations: string[]; notes: string[]; candidate_hash: string | null;
}
export interface RequestRow {
  id: string; snapshot_id: string; status: string; request: { src_device: string; dst_device: string; proto: string; port: number | null; reason: string };
  result: AccessResult; approver?: string; new_snapshot_id?: string; reason?: string;
}
export interface DocRow { doc_id: string; version: number; status: string; title: string; tags: string[]; quarantined: boolean; flags: string[] }
export interface UploadResult { doc_id: string; version: number; chunks: number; quarantined: boolean; flags: string[] }
