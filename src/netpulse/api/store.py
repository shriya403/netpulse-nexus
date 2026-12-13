"""SQLite persistence (stdlib). Postgres is the planned production store (P1).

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
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.Lock()
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS investigations(
          id TEXT PRIMARY KEY, case_id TEXT NOT NULL, idem_key TEXT UNIQUE, status TEXT NOT NULL,
          report TEXT NOT NULL, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS audit_events(
          id INTEGER PRIMARY KEY AUTOINCREMENT, inv_id TEXT NOT NULL, ts REAL NOT NULL, event TEXT NOT NULL);
        """)

    def by_key(self, key):
        with self.lock:
            return self.db.execute("SELECT id FROM investigations WHERE idem_key=?", (key,)).fetchone()

    def save(self, inv_id, case_id, key, status, report: dict):
        with self.lock, self.db:
            self.db.execute("INSERT OR REPLACE INTO investigations VALUES(?,?,?,?,?,?)",
                            (inv_id, case_id, key, status, json.dumps(report, default=str), time.time()))

    def get(self, inv_id):
        with self.lock:
            r = self.db.execute("SELECT id,case_id,status,report FROM investigations WHERE id=?", (inv_id,)).fetchone()
        return None if r is None else {"id": r[0], "case_id": r[1], "status": r[2], "report": json.loads(r[3])}

    def add_audit(self, inv_id, event: dict):
        with self.lock, self.db:
            self.db.execute("INSERT INTO audit_events(inv_id,ts,event) VALUES(?,?,?)", (inv_id, time.time(), json.dumps(event, default=str)))

    def audit(self, inv_id):
        with self.lock:
            rows = self.db.execute("SELECT ts,event FROM audit_events WHERE inv_id=? ORDER BY id", (inv_id,)).fetchall()
        return [{"ts": t, **json.loads(e)} for t, e in rows]
