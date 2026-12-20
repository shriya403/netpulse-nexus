"""FastAPI service, versioned under /api/v1. Errors use RFC 7807 problem+json with a request id."""
from __future__ import annotations

import json
import threading
import uuid
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from netpulse.agent.graph import investigate, diagnosis_mode, limitations, pending_envelope, complete_pending
from netpulse.live import Settings
from netpulse.llm.ollama import Ollama, ServiceError
from netpulse.retrieval.live_index import LiveIndex
from netpulse.security.auth import Accounts
from netpulse.telemetry import span, setup
from netpulse.data.incidents import generate_cases
from netpulse.data.runbooks import RUNBOOKS
from netpulse.retrieval.index import DocumentRejected, Index
from netpulse.security.pii import redact
from netpulse.twin.policy import verify
from netpulse.twin import scenario as sc
from netpulse.twin.access import AccessRequest, check_request
from netpulse.twin.change import Change, ChangeError, apply_change
from netpulse.twin.importer import UnsupportedACLLine, parse_acl
from netpulse.twin.models import Policy, Snapshot
from netpulse.twin.verification import NotPermittedError, VerificationError, VerificationRecord, approve, snapshot_hash
from netpulse.twin.reach import check_flow
from netpulse.twin.verification import create_record

from .store import Store

STATIC = Path(__file__).parent / "static"
LAYOUT = {"app-01": (70, 60), "sw-app": (230, 60), "corp-pc": (70, 220), "sw-corp": (230, 220),
          "fw-core": (390, 140), "sw-db": (550, 140), "db-01": (710, 140)}


class ApproveBody(BaseModel):
    approve: bool
    approver: str = "demo-user"


class InvestigateBody(BaseModel):
    case_id: str


class SnapshotBody(BaseModel):
    name: str
    snapshot: Snapshot
    policy: Policy = Policy()


class ImportAclBody(BaseModel):
    name: str
    base_snapshot_id: str
    firewall_id: str
    acl_text: str


class DocumentBody(BaseModel):
    doc_id: str
    title: str
    body: str
    version: int = 1
    tags: list[str] = []


class ValidateBody(BaseModel):
    change: Change
    incident_id: str = "CHG-REVIEW"


def problem(status: int, title: str, detail: str, request: Request):
    return JSONResponse(status_code=status, media_type="application/problem+json",
                        content={"type": "about:blank", "title": title, "status": status, "detail": detail,
                                 "request_id": getattr(request.state, "request_id", None)})


def create_app(db_path: str = ":memory:", n_cases: int = 30, results_path: str = "results/eval_results.json", settings: Settings | None = None) -> FastAPI:
    app = FastAPI(title="NETPULSE NEXUS", version="0.1.0",
                  description="Synthetic data only. Recommendation-only; changes apply to a simulation.")
    settings = settings or Settings()
    settings.validate()
    store = Store(db_path, settings.database_url)
    cache = None
    if settings.redis_url:
        import redis
        cache = redis.Redis.from_url(settings.redis_url, socket_connect_timeout=3, socket_timeout=3)
        cache.ping()
    accounts = Accounts(settings.auth_file) if settings.auth_file else None
    reranker = None
    if settings.reranker:
        from sentence_transformers import CrossEncoder
        reranker = CrossEncoder(settings.reranker, device="cpu")
    llm = Ollama(settings.ollama_url, settings.model, settings.embedding_model, settings.embedding_dim, cache=cache) if settings.mode == "live" else None
    # Replay stored versions before the expensive live index build.
    base = Index(RUNBOOKS)
    for d in store.stored_documents():
        try: base.add_document(d)
        except DocumentRejected: pass
    idx = LiveIndex(base.docs,llm,settings.qdrant_url,reranker=reranker) if llm else base
    cases = {c.case_id: c for c in generate_cases(n_cases)}
    mutation_lock = threading.RLock()
    app.state.index, app.state.store, app.state.llm = idx, store, llm

    def identity(request, role=None, user="demo-user"):
        if accounts is None: return role or "viewer",user
        name,actual=request.state.identity
        effective = "approver" if actual in ("approver","admin") else actual
        # The old demo selector can only reduce authority, never grant it.
        if role == "viewer" and effective == "approver": effective = "viewer"
        return effective,name

    @app.middleware("http")
    async def request_id(request: Request, call_next):
        request.state.request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        if settings.shared_demo and request.method in ("POST","PUT","PATCH","DELETE"):
            if request.headers.get("Sec-Fetch-Site") == "cross-site":
                return problem(403, "Forbidden", "cross-site mutation refused", request)
            try:
                length = int(request.headers.get("Content-Length", "-1"))
            except ValueError:
                length = -1
            if length < 0:
                return problem(411, "Length required", "a bounded JSON body is required", request)
            if length > 1_048_576:
                return problem(413, "Request too large", "JSON body exceeds 1 MiB", request)
        if accounts is not None and request.url.path != "/api/v1/health":
            from starlette.concurrency import run_in_threadpool
            who = await run_in_threadpool(accounts.authenticate, request.headers.get("Authorization", ""))
            if who is None:
                return JSONResponse({"detail":"Authentication required"}, status_code=401, headers={"WWW-Authenticate": 'Basic realm="NETPULSE"'})
            request.state.identity = who
            if request.method in ("POST","PUT","PATCH","DELETE") and request.headers.get("Content-Type", "").split(";")[0] != "application/json":
                return problem(415,"Unsupported media type","JSON required",request)
            if request.method in ("POST","PUT","PATCH","DELETE") and who[1] == "viewer":
                return problem(403,"Forbidden","viewer is read-only",request)
        with span("http."+request.method):
            resp = await call_next(request)
        resp.headers["X-Request-ID"] = request.state.request_id
        if settings.shared_demo:
            resp.headers["Cache-Control"] = "no-store"
            resp.headers["X-Content-Type-Options"] = "nosniff"
            resp.headers["X-Frame-Options"] = "DENY"
            resp.headers["Referrer-Policy"] = "no-referrer"
        return resp

    @app.exception_handler(HTTPException)
    async def http_exc(request: Request, e: HTTPException):
        return problem(e.status_code, "Request failed", str(e.detail), request)

    @app.exception_handler(ServiceError)
    async def service_exc(request: Request, e: ServiceError):
        return problem(503, "Dependency unavailable", str(e), request)

    @app.exception_handler(RequestValidationError)
    async def val_exc(request: Request, e: RequestValidationError):
        return problem(422, "Validation error", redact(json.dumps([{k:v for k,v in err.items() if k in ("loc","type","msg")} for err in e.errors()], default=str)[:500]), request)

    ui_dir = STATIC / "ui"
    if (ui_dir / "index.html").exists():
        app.mount("/ui", StaticFiles(directory=ui_dir), name="ui")

    @app.get("/", include_in_schema=False)
    def index():
        built = ui_dir / "index.html"
        return FileResponse(built if built.exists() else STATIC / "index.html")

    @app.get("/live-status.js", include_in_schema=False)
    def live_status_script():
        return FileResponse(STATIC / "live-status.js", media_type="application/javascript")

    @app.get("/legacy", include_in_schema=False)
    def legacy():
        return FileResponse(STATIC / "index.html")

    @app.get("/api/v1/health")
    def health():
        return {"status": "ok", "cases": len(cases), "chunks": len(idx.chunks), "data": "synthetic",
                "mode":settings.mode,"storage":"postgresql" if store.pg else "sqlite","auth":"basic" if accounts else "demo-header",
                "embedding_model":idx.dense.model,"reranker":settings.reranker or None}

    @app.get("/api/v1/system")
    def system_health():
        import httpx
        checks = {}
        def probe(name, fn):
            try: checks[name] = {"ok":bool(fn())}
            except Exception: checks[name] = {"ok":False}
        with store.lock: probe("database",lambda:store._execute("SELECT 1").fetchone()[0]==1)
        if cache: probe("redis",cache.ping)
        else: checks["redis"]={"ok":None,"configured":False}
        if llm:
            def tags():
                r=llm.http.get("/api/tags",timeout=5); r.raise_for_status(); return {m["name"] for m in r.json()["models"]}
            try:
                available=tags()
                checks["llm"]={"ok":settings.model in available,"model":settings.model}
                checks["embeddings"]={"ok":settings.embedding_model in available,"model":settings.embedding_model}
            except Exception:
                checks["llm"]={"ok":False}; checks["embeddings"]={"ok":False}
            probe("qdrant",lambda:idx.dense._request("GET","/collections/"+idx.dense.collection)["status"]=="ok")
        else:
            for name in ("llm","embeddings","qdrant"): checks[name]={"ok":None,"configured":False}
        return {"mode":settings.mode,"services":checks,"auth":"basic" if accounts else "demo-header","collection":getattr(idx.dense,"collection",None),"reranker":settings.reranker or None}

    @app.get("/api/v1/me")
    def me(request: Request):
        role,user=identity(request)
        return {"user":user,"role":role,"auth":"basic" if accounts else "demo-header"}

    @app.get("/api/v1/cases")
    def list_cases():                       # agent-visible fields only; ground truth never leaves the server
        return [{"case_id": c.case_id, "split": c.split, "ticket": c.incident.ticket} for c in cases.values()]

    @app.get("/api/v1/cases/{case_id}")
    def case_detail(case_id: str):
        c = cases.get(case_id)
        if c is None:
            raise HTTPException(404, f"unknown case {case_id}")
        i = c.incident
        return {"case_id": c.case_id, "split": c.split, "ticket": redact(i.ticket),
                "logs": [redact(l) for l in i.logs], "change_history": i.change_history}

    def _case(case_id: str):
        if case_id not in cases:
            raise HTTPException(404, f"unknown case {case_id}")
        return cases[case_id]

    @app.get("/api/v1/cases/{case_id}/topology")
    def topology(case_id: str):
        c = _case(case_id)
        snap = c.snapshot
        verdicts = [check_flow(snap, f) for f in c.policy.required + c.policy.forbidden]
        blocked = {f.name for f, v in zip(c.policy.required + c.policy.forbidden, verdicts) if not v.allowed}
        return {"version": snap.version, "note": snap.note, "synthetic": True,
                "nodes": [{"id": d.id, "kind": d.kind, "zone": d.zone, "ip": d.ip, "x": LAYOUT.get(d.id, (0, 0))[0], "y": LAYOUT.get(d.id, (0, 0))[1],
                           "rules": [r.model_dump() for r in d.acl]} for d in snap.devices],
                "links": [{"a": l.a, "b": l.b, "up": l.up} for l in snap.links],
                "required": [{"name": f.name, "allowed": v.allowed, "reason": v.reason, "blocked_by": [b.model_dump() for b in v.blocked_by]}
                             for f, v in zip(c.policy.required, verdicts)],
                "forbidden": [{"name": f.name, "allowed": v.allowed} for f, v in zip(c.policy.forbidden, verdicts[len(c.policy.required):])],
                "blocked_flows": sorted(blocked)}

    @app.post("/api/v1/investigations", status_code=201)
    def start(body: InvestigateBody, request: Request, idempotency_key: str | None = Header(default=None)):
        c = _case(body.case_id)
        key = f"{idempotency_key}:{body.case_id}" if idempotency_key else None
        if key and (row := store.by_key(key)):
            return store.get(row[0])
        out, interrupted, ctx = investigate(c, idx.hybrid, approver=None, llm=llm)
        inv_id = "inv-" + uuid.uuid4().hex[:10]
        report = out.get("report") or {
            "status": out["status"], "incident_id": c.case_id, "hypotheses": out.get("hypotheses", []),
            "mode":diagnosis_mode(out,llm),"llm":out.get("llm",{}),"limitations":limitations(llm),
            "chosen": out.get("chosen"), "citations": out.get("citations", []), "quarantined_documents": out.get("quarantined", []),
            "rejected_alternatives": out.get("rejected_alternatives", []),
            "awaiting": {"diff": list(ctx["chosen"].record.diff), "record_id": ctx["chosen"].record.record_id,
                         "candidate_hash": ctx["chosen"].record.candidate_hash, "decision": ctx["chosen"].record.decision}}
        envelope = pending_envelope(out, ctx, llm) if interrupted else None
        events = list(ctx["runner"].audit) + [{"event": "investigation_created", "request_id": request.state.request_id}]
        stored_id = store.create_investigation(inv_id, c.case_id, key, out["status"], report, envelope, events)
        return store.get(stored_id)

    @app.get("/api/v1/investigations/{inv_id}")
    def get_inv(inv_id: str):
        r = store.get(inv_id)
        if r is None:
            raise HTTPException(404, "investigation not found")
        return r

    @app.get("/api/v1/investigations/{inv_id}/audit")
    def get_audit(inv_id: str):
        if store.get(inv_id) is None:
            raise HTTPException(404, "investigation not found")
        return store.audit(inv_id)

    @app.post("/api/v1/investigations/{inv_id}/approval")
    def approval(inv_id: str, body: ApproveBody, request: Request, x_role: str = Header(default="viewer")):
        x_role, user = identity(request, x_role, body.approver)
        body.approver = user
        if accounts is not None and x_role != "approver": raise HTTPException(403,"only approver may decide")
        with mutation_lock:
            return _approve_investigation(inv_id, body, request, x_role)

    def _approve_investigation(inv_id, body, request, x_role):
        row = store.get(inv_id)
        if row is None:
            raise HTTPException(404, "investigation not found")
        if row["status"] != "awaiting_approval":
            raise HTTPException(409, "not awaiting approval")
        envelope = store.pending_approval(inv_id)
        if envelope is None:
            raise HTTPException(409, "no durable verification record; re-run this legacy investigation")
        # In fixture mode the role selector intentionally demonstrates a refused
        # approval. Authenticated live users are authorized before this point.
        if not body.approve and x_role != "approver":
            raise HTTPException(403, "only approver may decide")
        try:
            report, events = complete_pending(_case(row["case_id"]), envelope, row["report"]["awaiting"],
                                               {"approve": body.approve, "approver": body.approver, "role": x_role})
        except (VerificationError, ChangeError, KeyError, ValueError, TypeError):
            raise HTTPException(409, "stored verification invalid or stale; re-run investigation") from None
        events.append({"event": "approval_decision", "approve": body.approve, "approver": body.approver,
                       "role": x_role, "outcome": report["status"], "request_id": request.state.request_id})
        if not store.finish_investigation(inv_id, report["status"], report, events):
            raise HTTPException(409, "investigation already decided")
        return store.get(inv_id)

    @app.post("/api/v1/changes/validate")
    def validate_change(body: ValidateBody):
        """Mode B: preventive change validation against the baseline snapshot (no incident needed)."""
        try:
            rec, cand = create_record(body.incident_id, sc.baseline(), body.change, sc.POLICY)
        except ChangeError as e:
            raise HTTPException(422, str(e))
        base_rep = verify(sc.baseline(), sc.POLICY)
        return {"decision": rec.decision, "violations": rec.report.violations, "diff": list(rec.diff),
                "baseline_ok": base_rep.ok, "baseline_verdicts": [v.model_dump() for v in base_rep.verdicts],
                "base_hash": rec.base_hash, "candidate_hash": rec.candidate_hash, "record_id": rec.record_id,
                "assumptions": list(rec.assumptions), "verdicts": [v.model_dump() for v in rec.report.verdicts]}

    @app.get("/api/v1/examples/chg-1042")
    def example_change():
        return {"change": sc.BAD_CHANGE.model_dump(mode="json")}

    @app.get("/api/v1/retrieval/search")
    def search(q: str, mode: str = "hybrid", k: int = 5):
        if not q.strip() or len(q)>2000 or not 1<=k<=100: raise HTTPException(422,"invalid query or k")
        r = {"bm25": idx.bm25, "dense": idx.dense, "hybrid": idx.hybrid}.get(mode)
        if r is None:
            raise HTTPException(422, "mode must be bm25, dense or hybrid")
        return {"mode": mode, "embedding_model": idx.dense.model,
                "results": [{"chunk_id": c.chunk_id, "doc_id": c.doc_id, "version": c.version, "status": c.status,
                             "section": c.section, "score": round(s, 4), "excerpt": redact(c.text[:160]),
                             "quarantined": c.doc_id in idx.doc_flags, "flags": idx.doc_flags.get(c.doc_id, [])} for c, s in r.search(q, k)]}

    @app.get("/api/v1/chunks")
    def list_chunks():
        return {"embedding_model": idx.dense.model, "count": len(idx.chunks),
                "chunks": [{"chunk_id": c.chunk_id, "doc_id": c.doc_id, "version": c.version, "status": c.status,
                            "section": c.section, "tags": list(c.tags)} for c in idx.chunks]}


    # ------------------------------------------------------------------ snapshots (bring your own network)
    @app.get("/api/v1/examples/snapshot")
    def example_snapshot():
        return {"name": "example enterprise network", "snapshot": sc.baseline().model_dump(mode="json"), "policy": sc.POLICY.model_dump(mode="json")}

    @app.post("/api/v1/snapshots", status_code=201)
    def create_snapshot(body: SnapshotBody):
        sid = "snap-" + uuid.uuid4().hex[:8]
        store.put_snapshot(sid, body.name, body.snapshot.model_dump(mode="json"), body.policy.model_dump(mode="json"))
        rep = verify(body.snapshot, body.policy)
        return {"id": sid, "name": body.name, "policy_ok": rep.ok, "violations": rep.violations}

    @app.get("/api/v1/snapshots")
    def snapshots():
        return store.list_snapshots()

    def _snap(sid: str):
        row = store.get_snapshot(sid)
        if row is None:
            raise HTTPException(404, f"unknown snapshot {sid}")
        return row, Snapshot.model_validate(row["snapshot"]), Policy.model_validate(row["policy"])

    @app.get("/api/v1/snapshots/{sid}")
    def snapshot_detail(sid: str):
        row, snap, pol = _snap(sid)
        rep = verify(snap, pol)
        return {**row, "policy_ok": rep.ok, "violations": rep.violations}

    @app.post("/api/v1/snapshots/import-acl", status_code=201)
    def import_acl(body: ImportAclBody):
        row, snap, pol = _snap(body.base_snapshot_id)
        try:
            rules = parse_acl(body.acl_text)
        except UnsupportedACLLine as e:
            raise HTTPException(422, str(e))
        new = snap.model_copy(deep=True)
        try:
            fw = new.device(body.firewall_id)
        except KeyError:
            raise HTTPException(422, f"unknown device {body.firewall_id}")
        if fw.kind != "firewall":
            raise HTTPException(422, f"{fw.id} is not a firewall")
        fw.acl = rules
        new.parent_version, new.version, new.note = snap.version, snap.version + 1, f"imported ACL for {fw.id}"
        sid = "snap-" + uuid.uuid4().hex[:8]
        store.put_snapshot(sid, body.name, new.model_dump(mode="json"), pol.model_dump(mode="json"), parent=body.base_snapshot_id)
        rep = verify(new, pol)
        return {"id": sid, "name": body.name, "rules_imported": len(rules), "policy_ok": rep.ok, "violations": rep.violations}

    # ------------------------------------------------------------------ firewall-opening requests
    @app.post("/api/v1/snapshots/{sid}/requests", status_code=201)
    def create_request(sid: str, body: AccessRequest):
        row, snap, pol = _snap(sid)
        try:
            res = check_request(snap, pol, body)
        except KeyError as e:
            raise HTTPException(422, f"unknown device {e.args[0]}")
        except ValueError as e:
            raise HTTPException(422, str(e))
        rid = "req-" + uuid.uuid4().hex[:8]
        status = "pending" if res.decision == "pass" else res.decision
        payload = res.model_dump(mode="json")
        store.put_request(rid, sid, status, body.model_dump(mode="json"), payload)
        store.add_audit(rid, {"event": "request_checked", "decision": res.decision})
        return store.get_request(rid)

    @app.get("/api/v1/requests")
    def requests_list():
        return store.list_requests()

    @app.get("/api/v1/requests/{rid}")
    def request_detail(rid: str):
        r = store.get_request(rid)
        if r is None:
            raise HTTPException(404, "request not found")
        return r

    @app.get("/api/v1/requests/{rid}/audit")
    def request_audit(rid: str):
        if store.get_request(rid) is None:
            raise HTTPException(404, "request not found")
        return store.audit(rid)

    @app.post("/api/v1/requests/{rid}/approval")
    def request_approval(rid: str, body: ApproveBody, request: Request, x_role: str = Header(default="viewer")):
        x_role, user = identity(request, x_role, body.approver)
        body.approver = user
        if accounts is not None and x_role != "approver": raise HTTPException(403,"only approver may decide")
        with mutation_lock:
            return _decide_request(rid,body,request,x_role)

    def _decide_request(rid, body, request, x_role):
        r = store.get_request(rid)
        if r is None:
            raise HTTPException(404, "request not found")
        if r["status"] != "pending":
            raise HTTPException(409, f"request is '{r['status']}', not pending")
        row, snap, pol = _snap(r["snapshot_id"])
        result = r["result"]
        audit = {"request_id": request.state.request_id, "approver": body.approver, "role": x_role}
        if x_role != "approver":
            reason = f"role '{x_role}' may not approve"
            store.add_audit(rid, {"event": "approval_refused", "reason": reason, **audit})
            raise HTTPException(403, reason)
        if not body.approve:
            if not store.decide_request(rid, "rejected", {"decided_by": body.approver}, {"event": "request_rejected", **audit}):
                raise HTTPException(409, "request already decided")
            return store.get_request(rid)
        try:
            record = VerificationRecord.model_validate(result["record"])
            change = Change.model_validate(result["change"])
            if record.base_hash != snapshot_hash(snap) or change != record.change:
                raise VerificationError("the stored request no longer matches its verified base/change")
            candidate = apply_change(snap, change)
            approve(record, candidate, pol, body.approver, x_role)
            # Recompute the request using the current stored snapshot and policy;
            # policy PASS alone does not prove that this requested flow is restored.
            checked = check_request(snap, pol, AccessRequest.model_validate(r["request"]))
            if checked.decision != "pass" or checked.candidate_hash != record.candidate_hash:
                raise VerificationError("requested flow no longer matches a verified candidate")
        except NotPermittedError as e:
            store.add_audit(rid, {"event": "approval_refused", "reason": str(e), **audit})
            raise HTTPException(403, str(e))                       # stays pending; a real approver can still decide
        except (VerificationError, ChangeError, KeyError, ValueError, TypeError) as e:
            reason = str(e) if isinstance(e, VerificationError) else "invalid stored request"
            if not store.decide_request(rid, "refused", {"reason": reason},
                                        {"event": "approval_refused", "reason": reason, **audit}):
                raise HTTPException(409, "request already decided")
            raise HTTPException(409, reason)
        new_id = "snap-" + uuid.uuid4().hex[:8]
        if not store.decide_request(rid, "approved", {"approver": body.approver, "new_snapshot_id": new_id},
                                    {"event": "request_approved", "new_snapshot_id": new_id, **audit},
                                    (new_id, f"{row['name']} + {rid}", row["id"], candidate.model_dump(mode="json"), pol.model_dump(mode="json"))):
            raise HTTPException(409, "request already decided")
        return store.get_request(rid)

    # ------------------------------------------------------------------ runbook ingestion
    @app.post("/api/v1/documents", status_code=201)
    def upload_document(body: DocumentBody, request: Request, x_role: str = Header(default="viewer")):
        x_role,_ = identity(request,x_role)
        if x_role != "approver":
            raise HTTPException(403, "only the approver role may upload runbooks")
        with mutation_lock:
            try: out = idx.add_document(body.model_dump())
            except DocumentRejected as e: raise HTTPException(422,str(e))
            store.add_document(body.model_dump())
            return out

    @app.get("/api/v1/documents")
    def documents():
        return [{"doc_id": d["doc_id"], "version": d["version"], "status": d["status"], "title": d["title"], "tags": d["tags"],
                 "quarantined": d["doc_id"] in idx.doc_flags, "flags": idx.doc_flags.get(d["doc_id"], [])} for d in idx.docs]

    @app.get("/api/v1/eval/results")
    def eval_results():
        p = Path(results_path)
        if not p.exists():
            raise HTTPException(404, "no results yet; run: python -m netpulse.eval.live_run" if llm else "no results yet; run: python -m netpulse.eval.run")
        return json.loads(p.read_text())

    return app


setup()
_settings = Settings.from_env()
app = create_app(db_path=_settings.sqlite_path, settings=_settings, results_path="results/live_eval_results.json" if _settings.mode == "live" else "results/eval_results.json")
