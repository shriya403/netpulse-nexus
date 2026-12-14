"""Start the real application on Windows using existing local containers. No secrets printed."""
import argparse
import getpass
import os
import sys
from pathlib import Path
from urllib.parse import quote

p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8000);p.add_argument('--demo-auth',action='store_true',help='Local demo ONLY; uses existing role dropdown, not authentication');p.add_argument('--sqlite',action='store_true',help='Explicitly use persistent SQLite instead of PostgreSQL');p.add_argument('--no-redis',action='store_true');p.add_argument('--rerank',action='store_true');p.add_argument('--otel',action='store_true');a=p.parse_args()
os.chdir(Path(__file__).resolve().parents[1])
os.environ['NETPULSE_MODE']='live'
if a.sqlite:
    os.environ.pop('NETPULSE_DATABASE_URL',None);os.environ['NETPULSE_SQLITE_PATH']='netpulse-live.db'
elif not os.getenv('NETPULSE_DATABASE_URL'):
    pw=getpass.getpass('Existing netpulse PostgreSQL password: ')
    os.environ['NETPULSE_DATABASE_URL']='postgresql://netpulse:'+quote(pw,safe='')+'@127.0.0.1:15432/netpulse'
if a.no_redis:os.environ.pop('NETPULSE_REDIS_URL',None)
else:os.environ.setdefault('NETPULSE_REDIS_URL','redis://127.0.0.1:16379/0')
if a.demo_auth:
    os.environ.pop('NETPULSE_AUTH_FILE',None);print('LOCAL DEMO ONLY: role headers are not authentication.')
else:
    file=os.getenv('NETPULSE_AUTH_FILE','accounts.local.json')
    if not Path(file).exists():
        from netpulse.security.auth import hash_password
        import json
        pw=getpass.getpass('Create local approver password (12+ characters): ')
        if len(pw)<12 or pw!=getpass.getpass('Confirm approver password: '):sys.exit('Password too short or confirmation mismatch')
        Path(file).write_text(json.dumps({'approver':{'role':'approver','hash':hash_password(pw)}},indent=2))
        print('Browser login username: approver')
    os.environ['NETPULSE_AUTH_FILE']=file
if a.rerank:os.environ.setdefault('NETPULSE_RERANKER','cross-encoder/ms-marco-MiniLM-L-6-v2')
if a.otel:os.environ['NETPULSE_OTEL']='console'
print('Starting live NETPULSE on http://127.0.0.1:'+str(a.port)+' (single worker)')
import uvicorn
uvicorn.run('netpulse.api.app:app',host='127.0.0.1',port=a.port,workers=1)
