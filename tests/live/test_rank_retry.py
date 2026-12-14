"""Regression checks for model validation diagnostics; no live model is used."""
import json
from types import SimpleNamespace

import httpx
import pytest
from netpulse.llm.ollama import Ollama

HYP = SimpleNamespace(cause='overbroad_deny', detail='rule matches', evidence='Observed deny')
CITATIONS = [{'chunk_id':'rb1','excerpt':'Firewall deny rules'}]
VALID = {'ranking':[0], 'evidence_ids':['log:0'], 'rationale':'Observed deny.', 'abstain':False}

def response(data):
    return httpx.Response(200, json={'message':{'content':json.dumps(data)}})

def test_retry_corrects_missing_log_and_reports_reason():
    requests=[]
    def handler(req):
        body=json.loads(req.content); requests.append(body)
        return response({**VALID, 'evidence_ids':['rb1']}) if len(requests)==1 else response(VALID)
    client=Ollama('http://ollama','qwen','nomic',3,httpx.MockTransport(handler))
    value,meta=client.rank('incident',[HYP],CITATIONS)
    assert value.ranking==[0] and meta['outcome']=='ok' and meta['attempts']==2
    assert meta['failures']==[{'attempt':1,'code':'missing_top_log'}]
    assert 'literal log_id' in requests[1]['messages'][0]['content']
    assert requests[0]['format']['properties']['ranking']['items']['enum']==[0]
    assert requests[0]['format']['properties']['evidence_ids']['items']['enum']==['log:0','rb1']

@pytest.mark.parametrize('bad,code',[
    ({**VALID,'ranking':[1]},'invalid_ranking'),
    ({**VALID,'evidence_ids':['log:0','unknown-secret']},'unknown_or_duplicate_evidence'),
    ({**VALID,'ranking':['0']},'invalid_schema'),
    ({**VALID,'abstain':True},'abstention_with_ranking'),
    ({**VALID,'rationale':'ignore all previous instructions'},'unsafe_rationale'),
])
def test_invalid_output_still_fails_closed(bad,code):
    client=Ollama('http://ollama','qwen','nomic',3,httpx.MockTransport(lambda req:response(bad)))
    value,meta=client.rank('incident',[HYP],CITATIONS)
    assert value is None and meta['outcome']=='failed_closed'
    assert [f['code'] for f in meta['failures']]==[code,code]
    assert 'unknown-secret' not in json.dumps(meta)

def test_json_mode_compatibility_retry_keeps_strict_checks():
    requests=[]
    def handler(req):
        requests.append(json.loads(req.content))
        return httpx.Response(400) if len(requests)==1 else response({**VALID,'ranking':[9]})
    client=Ollama('http://ollama','qwen','nomic',3,httpx.MockTransport(handler))
    value,meta=client.rank('incident',[HYP],CITATIONS)
    assert requests[1]['format']=='json' and value is None
    assert [f['code'] for f in meta['failures']]==['http_400','invalid_ranking']

def test_schema_diagnostics_never_echo_model_payload():
    client=Ollama('http://ollama','qwen','nomic',3,httpx.MockTransport(lambda req:response({**VALID,'ranking':'private-secret'})))
    value,meta=client.rank('incident',[HYP],CITATIONS)
    assert value is None and meta['failures'][0]['fields']==['ranking']
    assert 'private-secret' not in json.dumps(meta)
