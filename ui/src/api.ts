import type { AccessResult, AuditEvent, DocRow, ImportResult, RequestRow, SnapshotDetail, SnapshotSummary, UploadResult, CaseDetail, CaseRow, EvalResults, Investigation, Role, SearchResponse, Topology, ValidateResult } from "./types";

export class ProblemError extends Error {
  constructor(public title: string, public detail: string, public requestId: string | null, public status: number) {
    super(`${title}: ${detail}`);
    this.name = "ProblemError";
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch("/api/v1" + path, init);
  const body = await r.json().catch(() => null);
  if (!r.ok) {
    throw new ProblemError(body?.title ?? "Request failed", String(body?.detail ?? r.statusText), body?.request_id ?? r.headers.get("X-Request-ID"), r.status);
  }
  return body as T;
}

const JSON_H = { "Content-Type": "application/json" };
export const uuid = (): string => globalThis.crypto?.randomUUID?.() ?? `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export type { AccessResult };
export const api = {
  health: () => req<{ status: string; cases: number; chunks: number; data: string }>("/health"),
  cases: () => req<CaseRow[]>("/cases"),
  caseDetail: (id: string) => req<CaseDetail>(`/cases/${encodeURIComponent(id)}`),
  topology: (id: string) => req<Topology>(`/cases/${encodeURIComponent(id)}/topology`),
  investigate: (caseId: string) =>
    req<Investigation>("/investigations", { method: "POST", headers: { ...JSON_H, "Idempotency-Key": uuid() }, body: JSON.stringify({ case_id: caseId }) }),
  decide: (invId: string, approve: boolean, role: Role) =>
    req<Investigation>(`/investigations/${invId}/approval`, {
      method: "POST", headers: { ...JSON_H, "X-Role": role }, body: JSON.stringify({ approve, approver: `ui-${role}` }),
    }),
  audit: (invId: string) => req<AuditEvent[]>(`/investigations/${invId}/audit`),
  example: () => req<{ change: unknown }>("/examples/chg-1042"),
  validate: (change: unknown, incidentId = "CHG-REVIEW") =>
    req<ValidateResult>("/changes/validate", { method: "POST", headers: JSON_H, body: JSON.stringify({ change, incident_id: incidentId }) }),
  search: (q: string, mode: string, k = 6) => req<SearchResponse>(`/retrieval/search?q=${encodeURIComponent(q)}&mode=${mode}&k=${k}`),
  evalResults: () => req<EvalResults>("/eval/results"),
  snapshots: () => req<SnapshotSummary[]>("/snapshots"),
  snapshot: (id: string) => req<SnapshotDetail>(`/snapshots/${id}`),
  exampleSnapshot: () => req<unknown>("/examples/snapshot"),
  createSnapshot: (body: unknown) => req<ImportResult>("/snapshots", { method: "POST", headers: JSON_H, body: JSON.stringify(body) }),
  importAcl: (body: { name: string; base_snapshot_id: string; firewall_id: string; acl_text: string }) =>
    req<ImportResult>("/snapshots/import-acl", { method: "POST", headers: JSON_H, body: JSON.stringify(body) }),
  createRequest: (sid: string, body: { src_device: string; dst_device: string; proto: string; port: number | null; reason: string }) =>
    req<RequestRow>(`/snapshots/${sid}/requests`, { method: "POST", headers: JSON_H, body: JSON.stringify(body) }),
  requests: () => req<Array<Pick<RequestRow, "id" | "snapshot_id" | "status" | "request">>>("/requests"),
  request: (id: string) => req<RequestRow>(`/requests/${id}`),
  decideRequest: (id: string, approve: boolean, role: Role) =>
    req<RequestRow>(`/requests/${id}/approval`, { method: "POST", headers: { ...JSON_H, "X-Role": role }, body: JSON.stringify({ approve, approver: `ui-${role}` }) }),
  documents: () => req<DocRow[]>("/documents"),
  uploadDoc: (doc: { doc_id: string; title: string; body: string; version: number; tags: string[] }, role: Role) =>
    req<UploadResult>("/documents", { method: "POST", headers: { ...JSON_H, "X-Role": role }, body: JSON.stringify(doc) }),
};
