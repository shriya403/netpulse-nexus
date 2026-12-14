"""Mutable document index: ingest -> chunk -> (re)index -> retrieve. Rebuilds are O(corpus); fine for runbook-sized corpora.

Version awareness: adding doc_id at a higher version marks older versions 'superseded' (they stay stored, but
are filtered out of answers). Injection scan is document-level: any flagged chunk quarantines the whole document.
"""
from __future__ import annotations

import re

from netpulse.security.injection import flag_documents

from .chunking import chunk_corpus
from .retrievers import BM25Retriever, HybridRetriever, LSARetriever

DOC_ID_RX = re.compile(r"^[A-Za-z0-9._-]{1,40}$")


class DocumentRejected(ValueError):
    pass


def validate_document(doc: dict) -> dict:
    if not DOC_ID_RX.match(str(doc.get("doc_id", ""))):
        raise DocumentRejected("doc_id must be 1-40 chars of letters, digits, . _ -")
    title, body = str(doc.get("title", "")).strip(), str(doc.get("body", "")).strip()
    if not title or len(title) > 200:
        raise DocumentRejected("title required (max 200 chars)")
    if not body or len(body) > 50_000:
        raise DocumentRejected("body required (max 50,000 chars)")
    tags = [str(t) for t in doc.get("tags", [])][:10]
    version = int(doc.get("version", 1))
    if version < 1:
        raise DocumentRejected("version must be >= 1")
    return {"doc_id": doc["doc_id"], "version": version, "status": "current", "title": title, "tags": tags, "body": body}


class Index:
    def __init__(self, docs: list[dict]):
        self.docs = [dict(d) for d in docs]
        self.rebuild()

    def rebuild(self) -> None:
        self.chunks = chunk_corpus(self.docs)
        self.bm25 = BM25Retriever(self.chunks)
        self.dense = LSARetriever(self.chunks)
        self.hybrid = HybridRetriever(self.bm25, self.dense)
        self.doc_flags = flag_documents(self.chunks)

    def add_document(self, raw: dict) -> dict:
        doc = validate_document(raw)
        same = [d for d in self.docs if d["doc_id"] == doc["doc_id"]]
        if any(d["version"] >= doc["version"] for d in same):
            raise DocumentRejected(f"version {doc['version']} is not newer than the existing version of {doc['doc_id']}")
        for d in same:
            d["status"] = "superseded"
        self.docs.append(doc)
        self.rebuild()
        n = sum(1 for c in self.chunks if c.doc_id == doc["doc_id"] and c.version == doc["version"])
        flags = self.doc_flags.get(doc["doc_id"], [])
        return {"doc_id": doc["doc_id"], "version": doc["version"], "chunks": n, "quarantined": bool(flags), "flags": flags}
