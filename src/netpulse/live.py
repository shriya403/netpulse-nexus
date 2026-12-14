"""Opt-in service configuration; fixture remains the backwards-compatible default."""
from __future__ import annotations
import os
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    mode: str = 'fixture'
    ollama_url: str = 'http://127.0.0.1:11434'
    model: str = 'qwen2.5:3b'
    embedding_model: str = 'nomic-embed-text:latest'
    embedding_dim: int = 768
    qdrant_url: str = 'http://127.0.0.1:6333'
    database_url: str = ''
    redis_url: str = ''
    reranker: str = ''
    auth_file: str = ''
    sqlite_path: str = ':memory:'
    @classmethod
    def from_env(cls):
        d = cls()
        values = {k: os.getenv('NETPULSE_'+k.upper(), str(v)) for k,v in vars(d).items()}
        values['embedding_dim'] = int(values['embedding_dim'])
        out = cls(**values)
        if out.mode not in ('fixture','live'):
            raise ValueError('NETPULSE_MODE must be fixture or live')
        return out
