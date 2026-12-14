"""Live acceptance checks against the actual running FastAPI app. Creates a marked test runbook and simulation records."""
import argparse
import getpass
import uuid
import httpx

p=argparse.ArgumentParser();p.add_argument('--url',default='http://127.0.0.1:8000');p.add_argument('--user',default='approver');a=p.parse_args()
with httpx.Client(base_url=a.url,timeout=240,trust_env=False) as c:
    def call(method,path,**kw):
        r=c.request(method,'/api/v1'+path,**kw);r.raise_for_status();return r.json()
    health=call('GET','/health');assert health['mode']=='live',health
    if health['auth']=='basic':c.auth=(a.user,getpass.getpass('NETPULSE application password: '))
    h=call('GET','/system'); print('SYSTEM:',h);assert all(v['ok'] is True for v in h['services'].values()),h
    assert health['storage']=='postgresql',health
    print('PASS actual app service probes')
    headers={'X-Role':'approver'}; marker='smoke-'+uuid.uuid4().hex[:10]
    d={'doc_id':marker,'title':'Verification '+marker,'body':'## Test\nTemporary acceptance check '+marker+' firewall connectivity reference','tags':['firewall'],'version':1}
    up=call('POST','/documents',json=d,headers=headers);assert not up['quarantined'],up
    hits=call('GET','/retrieval/search',params={'q':marker+' firewall connectivity reference','mode':'dense','k':20});assert hits['embedding_model'].startswith('nomic'),hits
    assert any(x['doc_id']==marker for x in hits['results']),hits
    print('PASS runbook ingestion + real neural Qdrant retrieval')
    inv=call('POST','/investigations',json={'case_id':'INC-000'}); rep=inv['report']; print('LLM:',rep.get('llm'), 'STATUS:',inv['status'])
    assert rep['mode']=='ollama-assisted-ranking' and rep['llm']['outcome']=='ok',rep
    assert inv['status']=='awaiting_approval' and rep['awaiting']['decision']=='pass',rep
    done=call('POST','/investigations/'+inv['id']+'/approval',json={'approve':True},headers=headers)
    assert done['status']=='resolved_simulated' and done['report']['approval']['post_change_policy_ok'],done
    assert call('GET','/investigations/'+inv['id'])['status']=='resolved_simulated'
    print('PASS real LLM + graph + verified simulation + stored record')
    assert call('POST','/investigations',json={'case_id':'INC-009'})['status'].startswith('abstained')
    ex=call('GET','/examples/chg-1042');assert call('POST','/changes/validate',json=ex)['decision']=='fail'
    snap=call('POST','/snapshots',json=call('GET','/examples/snapshot'))['id']
    safe=call('POST',f'/snapshots/{snap}/requests',json={'src_device':'corp-pc','dst_device':'app-01','port':8443})
    assert safe['status']=='pending',safe
    assert call('POST',f'/requests/{safe["id"]}/approval',json={'approve':True},headers=headers)['status']=='approved'
    unsafe=call('POST',f'/snapshots/{snap}/requests',json={'src_device':'corp-pc','dst_device':'db-01','port':5432})
    assert unsafe['result']['decision']=='fail',unsafe
    print('PASS abstention + preventive change rejection + firewall request simulation')
    print('ALL LIVE SMOKE CHECKS PASSED. Test records were retained for audit. This is not a production certification.')
