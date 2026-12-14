"""Persistent Qdrant REST retrieval with corpus-addressed collections and safe input filtering."""
from __future__ import annotations
import hashlib
import json
import uuid
from dataclasses import replace
import httpx
from netpulse.llm.ollama import ServiceError
from netpulse.security.pii import redact
from .index import Index
from .retrievers import BM25Retriever, HybridRetriever

class QdrantDense:
    name='dense_neural_qdrant'
    def __init__(self,chunks,ollama,url,transport=None):
        self.chunks=list(chunks); self.ollama=ollama; self.model=ollama.embedding_model
        self.http=httpx.Client(base_url=url,transport=transport,timeout=30,trust_env=False)
        manifest=[(c.chunk_id,hashlib.sha256(c.text.encode()).hexdigest()) for c in self.chunks]
        digest=hashlib.sha256(json.dumps([self.model,ollama.dim,manifest],sort_keys=True).encode()).hexdigest()[:24]
        self.collection='netpulse_'+digest
        self.by_id={str(uuid.uuid5(uuid.NAMESPACE_URL,self.collection+'/'+c.chunk_id)):c for c in self.chunks}
        path='/collections/'+self.collection
        exists=self._request('GET',path,allow_missing=True)
        if exists is None:
            self._request('PUT',path,{'vectors':{'size':ollama.dim,'distance':'Cosine'}})
        # Reconcile every known ID (not just count). Existing vectors in immutable corpus can be reused.
        ids=list(self.by_id)
        for start in range(0,len(ids),64):
            group=ids[start:start+64]
            present=self._request('POST',path+'/points',{'ids':group,'with_payload':False,'with_vector':False})
            seen={str(p['id']) for p in present.get('result',[])}
            missing=[i for i in group if i not in seen]
            if missing:
                vectors=ollama.embed([self.by_id[i].text for i in missing])
                points=[{'id':i,'vector':v,'payload':{'chunk_id':self.by_id[i].chunk_id,'doc_id':self.by_id[i].doc_id,
                    'version':self.by_id[i].version,'status':'current','embedding_model':self.model}} for i,v in zip(missing,vectors)]
                self._request('PUT',path+'/points?wait=true',{'points':points})

    def _request(self,method,path,body=None,allow_missing=False):
        try:
            r=self.http.request(method,path,json=body)
            if allow_missing and r.status_code==404:return None
            r.raise_for_status(); data=r.json()
            if data.get('status')!='ok': raise ServiceError('Qdrant returned non-ok status')
            return data
        except (httpx.HTTPError,ValueError) as exc: raise ServiceError(f'Qdrant request failed ({type(exc).__name__})') from None

    def search(self,query,k=10):
        if not self.chunks:return []
        vector=self.ollama.embed([query],query=True)[0]
        data=self._request('POST','/collections/'+self.collection+'/points/query',{'query':vector,'limit':min(k,len(self.chunks)), 'with_payload':False})
        return [(self.by_id[str(p['id'])],float(p['score'])) for p in data['result']['points'] if str(p['id']) in self.by_id]

class LiveHybrid(HybridRetriever):
    def __init__(self,bm25,dense,reranker=None):
        super().__init__(bm25,dense); self.reranker=reranker
    def search(self,query,k=10):
        if not self.bm25.chunks:return []
        rows=super().search(redact(query),k=max(k,20) if self.reranker else k)
        if self.reranker and rows:
            scores=self.reranker.predict([(redact(query),c.text) for c,_ in rows])
            rows=sorted(zip([c for c,_ in rows],map(float,scores)),key=lambda row:-row[1])
        return rows[:k]

class LiveIndex(Index):
    def __init__(self,docs,ollama,url,transport=None,reranker=None):
        self.ollama,self.url,self.transport,self.reranker=ollama,url,transport,reranker
        super().__init__(docs)
    def rebuild(self):
        # Build all new structures before publishing them; version and quarantine checked before model input.
        from .chunking import chunk_corpus
        from netpulse.security.injection import flag_documents
        original=chunk_corpus(self.docs); flags=flag_documents(original)
        chunks=[]
        for c in original:
            c=replace(c,text=redact(c.text))
            if len(c.text)<=1200: chunks.append(c); continue
            for n,start in enumerate(range(0,len(c.text),1080)):
                chunks.append(replace(c,chunk_id=f"{c.chunk_id}:p{n}",text=c.text[start:start+1200]))
        clean=[replace(c,text=redact(c.text)) for c in chunks if c.status=='current' and c.doc_id not in flags]
        # Keep raw lexical view for quarantine inspection; agent uses only safe current chunks.
        bm25=BM25Retriever(chunks); safe_bm25=BM25Retriever(clean)
        dense=QdrantDense(clean,self.ollama,self.url,self.transport)
        self.chunks,self.doc_flags,self.bm25,self.dense,self.hybrid=chunks,flags,bm25,dense,LiveHybrid(safe_bm25,dense,self.reranker)
    def add_document(self,raw):
        before=[dict(d) for d in self.docs]
        try:return super().add_document(raw)
        except Exception:
            self.docs=before
            raise
