"""Optional local HTTP Basic authentication. Use HTTPS for non-loopback deployments."""
import argparse
import base64
import getpass
import hashlib
import hmac
import json
import os
from pathlib import Path

ITERATIONS=600_000

def hash_password(password, salt=None):
    salt=salt or os.urandom(16)
    return salt.hex()+':'+hashlib.pbkdf2_hmac('sha256',password.encode(),salt,ITERATIONS).hex()

class Accounts:
    def __init__(self,path):
        self.accounts=json.loads(Path(path).read_text())
        if not self.accounts or any(v['role'] not in ('viewer','approver','engineer','admin') for v in self.accounts.values()):
            raise ValueError('Invalid accounts file')
        self.dummy=hash_password('dummy')
    def authenticate(self,header):
        try:
            kind,data=header.split(' ',1)
            if kind.lower()!='basic': return None
            user,pw=base64.b64decode(data,validate=True).decode().split(':',1)
            if len(pw)>1024:return None
            record=self.accounts.get(user)
            expected=record['hash'] if record else self.dummy
            got=hash_password(pw,bytes.fromhex(expected.split(':')[0]))
            if not hmac.compare_digest(got,expected) or not record:return None
            return user,record['role']
        except (ValueError,KeyError,TypeError): return None

def main():
    p=argparse.ArgumentParser(); p.add_argument('file'); p.add_argument('user'); p.add_argument('role',choices=['viewer','engineer','approver','admin']); a=p.parse_args()
    pw=getpass.getpass('New password (at least 12 characters): ')
    if len(pw)<12 or pw!=getpass.getpass('Confirm: '): raise SystemExit('Password too short or confirmation mismatch')
    path=Path(a.file); data=json.loads(path.read_text()) if path.exists() else {}
    data[a.user]={'role':a.role,'hash':hash_password(pw)}
    path.write_text(json.dumps(data,indent=2)); print('Account saved. Keep this file private.')
if __name__=='__main__':main()
