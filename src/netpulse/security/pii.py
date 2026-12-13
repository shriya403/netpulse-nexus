"""Regex PII / secret redaction applied before logs reach audit storage or a model.

Production would use Presidio (NER + recognizers); regexes are the offline stand-in and
catch only the patterns listed here. IP addresses are NOT redacted: they are the network data.
"""
from __future__ import annotations

import re

RULES = [
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "[EMAIL]"),
    (re.compile(r"(?<!\w)\+?\d{1,3}[-\s]?\d{5}[-\s]?\d{5}(?!\d)"), "[PHONE]"),
    (re.compile(r"(?i)(password|passwd|secret|api[_-]?key|token)\s*[=:]\s*\S+"), r"\1=[SECRET]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[SECRET]"),
    (re.compile(r"\b\d{4}\s\d{4}\s\d{4}\b"), "[ID_NUMBER]"),
]


def redact(text: str) -> str:
    for rx, repl in RULES:
        text = rx.sub(repl, text)
    return text
