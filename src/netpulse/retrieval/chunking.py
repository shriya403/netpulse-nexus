"""Heading-aware chunking: one chunk per '## ' section, prefixed with the doc title.

Why: sections of a runbook are self-contained (Symptom / Diagnosis / Resolution), so
splitting on headings keeps context together better than fixed-size windows.
Each chunk carries metadata for filtering and citation.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Chunk:
    chunk_id: str
    doc_id: str
    version: int
    status: str
    title: str
    section: str
    text: str
    tags: tuple[str, ...] = field(default_factory=tuple)


def chunk_runbook(doc: dict) -> list[Chunk]:
    parts = re.split(r"^## ", doc["body"].strip(), flags=re.M)
    out = []
    for i, part in enumerate(p for p in parts if p.strip()):
        head, _, body = part.partition("\n")
        out.append(Chunk(chunk_id=f"{doc['doc_id']}@v{doc['version']}#{i}", doc_id=doc["doc_id"],
                         version=doc["version"], status=doc["status"], title=doc["title"],
                         section=head.strip(), text=f"{doc['title']}. {head.strip()}. {body.strip()}",
                         tags=tuple(doc["tags"])))
    return out


def chunk_corpus(docs: list[dict]) -> list[Chunk]:
    return [c for d in docs for c in chunk_runbook(d)]
