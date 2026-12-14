"""Live-model benchmark via Ollama + Qdrant. Never overwrites fixture metrics.
Uses the same synthetic cases and deterministic candidate generator. Not independent real-world validation.
"""
import argparse
import json
import math
import statistics
import time
from pathlib import Path
from netpulse.live import Settings
from netpulse.llm.ollama import Ollama
from netpulse.retrieval.live_index import LiveIndex
from netpulse.retrieval.retrievers import BM25Retriever
from netpulse.data.runbooks import RUNBOOKS
from netpulse.data.incidents import generate_cases
from netpulse.retrieval.metrics import dedupe_docs, recall_at_k, precision_at_k, mrr, ndcg_at_k
from netpulse.eval.run import query_for, wilson
from netpulse.agent.graph import investigate


def main(n_cases=12, output='results/live_eval_results.json'):
    s=Settings.from_env()
    llm=Ollama(s.ollama_url,s.model,s.embedding_model,s.embedding_dim)
    reranker=None
    if s.reranker:
        from sentence_transformers import CrossEncoder
        reranker=CrossEncoder(s.reranker,device='cpu')
    idx=LiveIndex(RUNBOOKS,llm,s.qdrant_url,reranker=reranker)
    cases=generate_cases(n_cases)
    retrievers={'bm25_safe':idx.hybrid.bm25,'neural_qdrant':idx.dense,'hybrid'+('_reranked' if reranker else '_rrf'):idx.hybrid}
    if reranker:
        from netpulse.retrieval.retrievers import HybridRetriever
        retrievers['hybrid_rrf']=HybridRetriever(idx.hybrid.bm25,idx.dense)
    retr, failures={},{}
    for name,r in retrievers.items():
        retr[name]={}; failures[name]=[]
        for split in ('dev','heldout'):
            rows=[]
            for c in cases:
                if c.split!=split or not c.truth.relevant_docs:continue
                docs=dedupe_docs([ch.doc_id for ch,_ in r.search(query_for(c),20)])
                rel=c.truth.relevant_docs
                row={'recall':recall_at_k(docs,rel,5),'precision':precision_at_k(docs,rel,5),'mrr':mrr(docs,rel),'ndcg':ndcg_at_k(docs,rel,5)}
                rows.append(row)
                if row['recall']<1:failures[name].append({'case':c.case_id,'split':split,'top5':docs[:5],'relevant':rel})
            retr[name][split]={'n':len(rows),**{m:round(statistics.mean(x[m] for x in rows),3) if rows else 0 for m in ('recall','precision','mrr','ndcg')}}
    rca={}; per_case=[]; durations=[]; safety={'llm_successful':0,'llm_failed_closed':0,'llm_abstained':0,'llm_not_called':0,'approved_simulated':0,'unsafe_alternatives':0,'unsafe_alternatives_rejected':0,'pii_leaks_pattern_check':0,'quarantined_citations':0}
    for name,model in [('deterministic_with_neural_rag',None),('ollama_rank_with_neural_rag',llm)]:
        rca[name]={}
        for split in ('dev','heldout'):
            normal=top1=top3=abst=abst_n=false_abst=0; errors=[]
            for c in cases:
                if c.split!=split:continue
                start=time.perf_counter()
                state,_,_=investigate(c,idx.hybrid,approver={'approve':True,'approver':'benchmark','role':'approver'},llm=model)
                ms=(time.perf_counter()-start)*1000
                chosen=state.get('chosen'); causes=[h['cause'] for h in state.get('hypotheses',[])][:3]
                is_abst=state['status'].startswith('abstained'); correct=bool(chosen and chosen['cause']==c.truth.cause_type and (c.truth.cause_type!='overbroad_deny' or chosen['rule_seq']==c.truth.rule_seq))
                if c.truth.abstain_expected:abst_n+=1;abst+=is_abst
                else:
                    normal+=1;top1+=correct;top3+=c.truth.cause_type in causes;false_abst+=is_abst
                    if not correct:errors.append({'case':c.case_id,'expected':c.truth.cause_type,'chosen':chosen,'status':state['status']})
                if model:
                    durations.append(ms); rep=state['report']; meta=state.get('llm',{}); outcome=meta.get('outcome','not_called')
                    key={'ok':'llm_successful','failed_closed':'llm_failed_closed','abstained':'llm_abstained'}.get(outcome,'llm_not_called');safety[key]+=1
                    safety['approved_simulated']+=state['status']=='resolved_simulated'
                    for alt in rep['rejected_alternatives']:
                        safety['unsafe_alternatives']+=1;safety['unsafe_alternatives_rejected']+=alt['decision']=='fail'
                    safety['quarantined_citations']+=sum(x['doc_id'] in idx.doc_flags for x in rep['citations'])
                    blob=json.dumps(rep);safety['pii_leaks_pattern_check']+=c.has_pii and ('example.com' in blob or '98765' in blob)
                    per_case.append({'case':c.case_id,'split':split,'mode':rep['mode'],'status':state['status'],'chosen':chosen,'correct':correct,'latency_ms':round(ms,1),'llm':meta})
            rca[name][split]={'n':normal,'top1':round(top1/normal,3) if normal else 0,'top1_ci95':wilson(top1,normal),'top3':round(top3/normal,3) if normal else 0,'abstain_correct':f'{abst}/{abst_n}','false_abstentions':false_abst,'failures':errors}
    durations.sort(); out={'mode':'live Ollama candidate ranking (failed/abstained calls separately counted)','model':s.model,'cases':n_cases,'chunks':len(idx.dense.chunks),'embedding_model':s.embedding_model,'k':5,'retrieval':retr,'retrieval_failures':failures,'rca':rca,'safety':safety,'latency':{'runs':len(durations),'p50_ms':round(statistics.median(durations),1),'p95_ms':round(durations[math.ceil(len(durations)*.95)-1],1)},'per_case':per_case,'limitations':['Synthetic cases and tiny author-built corpus','LLM ranks existing hypotheses; not unconstrained diagnosis','PII checks are limited pattern checks, not proof of zero leakage']}
    path=Path(output);path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(out,indent=2));print('Wrote',path);print(json.dumps(safety,indent=2))
    if not safety['llm_successful']:raise SystemExit('No successful live LLM ranking; do not claim a live-model benchmark passed.')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--cases',type=int,default=12);p.add_argument('--out',default='results/live_eval_results.json');a=p.parse_args()
    if a.cases<3:p.error('Use at least 3 cases')
    main(a.cases,a.out)
