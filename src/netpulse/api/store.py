"""SQLite / PostgreSQL persistence, with a shared schema.

Tables: investigations (one row per run, idempotency key unique) and audit_events (append-only by
convention: the API exposes no update/delete). Pending approvals are held in memory by the API
process; after a restart a stored 'awaiting_approval' run cannot be resumed and must be re-run.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time


class Store:
    def __init__(self, path: str = ":memory:", database_url: str = ""):
        self.pg = bool(database_url)
        if self.pg:
            import psycopg
            self.db = psycopg.connect(database_url, autocommit=True, connect_timeout=5)
        else:
            self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.Lock()
        schema = """
        CREATE TABLE IF NOT EXISTS investigations(
          id TEXT PRIMARY KEY, case_id TEXT NOT NULL, idem_key TEXT UNIQUE, status TEXT NOT NULL,
          report TEXT NOT NULL, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS snapshots(
          id TEXT PRIMARY KEY, name TEXT NOT NULL, parent TEXT, snapshot TEXT NOT NULL, policy TEXT NOT NULL, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS requests(
          id TEXT PRIMARY KEY, snapshot_id TEXT NOT NULL, status TEXT NOT NULL, request TEXT NOT NULL, result TEXT NOT NULL,
          extra TEXT NOT NULL DEFAULT '{}', created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS documents(
          id INTEGER PRIMARY KEY AUTOINCREMENT, doc TEXT NOT NULL, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS audit_events(
          id INTEGER PRIMARY KEY AUTOINCREMENT, inv_id TEXT NOT NULL, ts REAL NOT NULL, event TEXT NOT NULL);
        """
        if self.pg:
            schema = schema.replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'BIGSERIAL PRIMARY KEY').replace('REAL NOT NULL','DOUBLE PRECISION NOT NULL')
            with self.db.transaction():
                for stmt in schema.split(';'):
                    if stmt.strip(): self.db.execute(stmt)
        else:
            self.db.executescript(schema)

    def _execute(self, sql, params=()):
        return self.db.execute(sql.replace('?', '%s') if self.pg else sql, params)

    def _transaction(self):
        return self.db.transaction() if self.pg else self.db

    def by_key(self, key):
        with self.lock:
            return self._execute("SELECT id FROM investigations WHERE idem_key=?", (key,)).fetchone()

    def save(self, inv_id, case_id, key, status, report: dict):
        with self.lock, self._transaction():
            self._execute("INSERT INTO investigations VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, report=excluded.report",
                            (inv_id, case_id, key, status, json.dumps(report, default=str), time.time()))

    def get(self, inv_id):
        with self.lock:
            r = self._execute("SELECT id,case_id,status,report FROM investigations WHERE id=?", (inv_id,)).fetchone()
        return None if r is None else {"id": r[0], "case_id": r[1], "status": r[2], "report": json.loads(r[3])}

    def add_audit(self, inv_id, event: dict):
        with self.lock, self._transaction():
            self._execute("INSERT INTO audit_events(inv_id,ts,event) VALUES(?,?,?)", (inv_id, time.time(), json.dumps(event, default=str)))

    def audit(self, inv_id):
        with self.lock:
            rows = self._execute("SELECT ts,event FROM audit_events WHERE inv_id=? ORDER BY id", (inv_id,)).fetchall()
        return [{"ts": t, **json.loads(e)} for t, e in rows]

    # ---- snapshots / requests / documents -------------------------------------------------
    def put_snapshot(self, sid, name, snapshot: dict, policy: dict, parent=None):
        with self.lock, self._transaction():
            self._execute("INSERT INTO snapshots VALUES(?,?,?,?,?,?)", (sid, name, parent, json.dumps(snapshot), json.dumps(policy), time.time()))

    def get_snapshot(self, sid):
        with self.lock:
            r = self._execute("SELECT id,name,parent,snapshot,policy,created FROM snapshots WHERE id=?", (sid,)).fetchone()
        return None if r is None else {"id": r[0], "name": r[1], "parent": r[2], "snapshot": json.loads(r[3]), "policy": json.loads(r[4]), "created": r[5]}

    def list_snapshots(self):
        with self.lock:
            rows = self._execute("SELECT id,name,parent,snapshot,created FROM snapshots ORDER BY created").fetchall()
        return [{"id": i, "name": n, "parent": p, "version": json.loads(s)["version"], "devices": len(json.loads(s)["devices"]), "created": c}
                for i, n, p, s, c in rows]

    def put_request(self, rid, snapshot_id, status, request: dict, result: dict):
        with self.lock, self._transaction():
            self._execute("INSERT INTO requests(id,snapshot_id,status,request,result,created) VALUES(?,?,?,?,?,?)",
                            (rid, snapshot_id, status, json.dumps(request), json.dumps(result, default=str), time.time()))

    def get_request(self, rid):
        with self.lock:
            r = self._execute("SELECT id,snapshot_id,status,request,result,extra FROM requests WHERE id=?", (rid,)).fetchone()
        return None if r is None else {"id": r[0], "snapshot_id": r[1], "status": r[2], "request": json.loads(r[3]),
                                       "result": json.loads(r[4]), **json.loads(r[5])}

    def update_request(self, rid, status, extra: dict):
        with self.lock, self._transaction():
            self._execute("UPDATE requests SET status=?, extra=? WHERE id=?", (status, json.dumps(extra), rid))

    def list_requests(self):
        with self.lock:
            rows = self._execute("SELECT id,snapshot_id,status,request,created FROM requests ORDER BY created DESC").fetchall()
        return [{"id": i, "snapshot_id": s, "status": st, "request": json.loads(rq), "created": c} for i, s, st, rq, c in rows]

    def add_document(self, doc: dict):
        with self.lock, self._transaction():
            self._execute("INSERT INTO documents(doc,created) VALUES(?,?)", (json.dumps(doc), time.time()))

    def stored_documents(self):
        with self.lock:
            return [json.loads(r[0]) for r in self._execute("SELECT doc FROM documents ORDER BY id").fetchall()]
