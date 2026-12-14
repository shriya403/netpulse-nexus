"""Retrievers behind one interface: search(query, k) -> ranked list of (Chunk, score).

- BM25Retriever: keyword, implemented from the formula (k1=1.5, b=0.75).
- LSARetriever: DENSE vectors from TF-IDF + truncated SVD (latent semantic analysis).
  It stands in for a neural embedding model, which cannot be downloaded in this sandbox.
  Model/version is recorded per index: EMBEDDING_MODEL. The interface accepts any
  embedder, so sentence-transformers can be swapped in later.
- HybridRRF: Reciprocal Rank Fusion, score = sum 1/(k + rank).
"""
from __future__ import annotations

import math
import re
from collections import Counter

import numpy as np

from .chunking import Chunk

STOP = set("a an the of to in on at is are was were be been it its and or for with from by as that this "
           "after before not no we our their they them you your can cannot do does did has have had".split())
EMBEDDING_MODEL = "lsa-svd-k24-v1"


def tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in STOP]


class BM25Retriever:
    name = "bm25"

    def __init__(self, chunks: list[Chunk], k1: float = 1.5, b: float = 0.75):
        self.chunks, self.k1, self.b = chunks, k1, b
        self.docs = [Counter(tokenize(c.text)) for c in chunks]
        self.len = [sum(d.values()) for d in self.docs]
        self.avg = (sum(self.len) / len(self.len) or 1.0) if self.len else 1.0
        df = Counter(t for d in self.docs for t in d)
        n = len(chunks)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def search(self, query: str, k: int = 10):
        q = tokenize(query)
        scores = []
        for i, d in enumerate(self.docs):
            s = 0.0
            for t in q:
                if t in d:
                    tf = d[t]
                    s += self.idf[t] * tf * (self.k1 + 1) / (tf + self.k1 * (1 - self.b + self.b * self.len[i] / self.avg))
            scores.append(s)
        order = sorted(range(len(scores)), key=lambda i: -scores[i])[:k]
        return [(self.chunks[i], scores[i]) for i in order if scores[i] > 0]


class LSARetriever:
    name = "dense_lsa"

    def __init__(self, chunks: list[Chunk], dim: int = 24):
        self.chunks = chunks
        toks = [tokenize(c.text) for c in chunks]
        self.vocab = {t: i for i, t in enumerate(sorted({t for ts in toks for t in ts}))}
        n = len(chunks)
        tf = np.zeros((n, len(self.vocab)))
        for i, ts in enumerate(toks):
            for t in ts:
                tf[i, self.vocab[t]] += 1
        df = (tf > 0).sum(axis=0)
        self.idf = np.log((1 + n) / (1 + df)) + 1
        x = np.log1p(tf) * self.idf
        u, s, vt = np.linalg.svd(x, full_matrices=False)
        k = min(dim, len(s))
        self.vt, self.s = vt[:k], s[:k]
        self.emb = self._norm(u[:, :k] * s[:k])
        self.model = EMBEDDING_MODEL

    @staticmethod
    def _norm(m):
        n = np.linalg.norm(m, axis=-1, keepdims=True)
        return m / np.where(n == 0, 1, n)

    def embed(self, text: str):
        v = np.zeros(len(self.vocab))
        for t in tokenize(text):
            if t in self.vocab:
                v[self.vocab[t]] += 1
        v = np.log1p(v) * self.idf
        return self._norm(v @ self.vt.T)

    def search(self, query: str, k: int = 10):
        sims = self.emb @ self.embed(query)
        order = np.argsort(-sims)[:k]
        return [(self.chunks[i], float(sims[i])) for i in order if sims[i] > 0]


def rrf(rankings: list[list[Chunk]], k: int = 60, top: int = 10) -> list[tuple[Chunk, float]]:
    """Reciprocal Rank Fusion. Needs ranks only, so BM25 and cosine scores need no calibration."""
    score: dict[str, float] = {}
    by_id: dict[str, Chunk] = {}
    for ranking in rankings:
        for rank, c in enumerate(ranking, start=1):
            score[c.chunk_id] = score.get(c.chunk_id, 0.0) + 1.0 / (k + rank)
            by_id[c.chunk_id] = c
    order = sorted(score, key=lambda i: -score[i])[:top]
    return [(by_id[i], score[i]) for i in order]


class HybridRetriever:
    name = "hybrid_rrf"

    def __init__(self, bm25: BM25Retriever, dense: LSARetriever, depth: int = 20):
        self.bm25, self.dense, self.depth = bm25, dense, depth

    def search(self, query: str, k: int = 10):
        r1 = [c for c, _ in self.bm25.search(query, self.depth)]
        r2 = [c for c, _ in self.dense.search(query, self.depth)]
        return rrf([r1, r2], top=k)
