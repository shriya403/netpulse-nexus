"""Create a separate, ignored local config for an authenticated synthetic demo."""
from getpass import getpass
import json
import secrets
from pathlib import Path
from netpulse.security.auth import hash_password

root = Path(__file__).resolve().parents[1]
env = root / ".env.demo"
account = root / "accounts.demo.local.json"
if env.exists() or account.exists():
    raise SystemExit("Demo configuration already exists. Reuse it; do not change an initialized database password.")
password = getpass("Create a new demo approver password (12+ characters): ")
if len(password) < 12 or password != getpass("Confirm demo password: "):
    raise SystemExit("Password too short or confirmation mismatch")
pg = secrets.token_hex(32)
with account.open("x", encoding="utf-8") as f:
    json.dump({"approver": {"role": "approver", "hash": hash_password(password)}}, f, indent=2)
with env.open("x", encoding="utf-8") as f:
    f.write(f"NETPULSE_PG_PASSWORD={pg}\n"
            f"NETPULSE_COMPOSE_DATABASE_URL=postgresql://netpulse:{pg}@postgres:5432/netpulse\n"
            "NETPULSE_ACCOUNTS_FILE=./accounts.demo.local.json\n"
            "NETPULSE_API_PORT=8020\n"
            "NETPULSE_SHARED_DEMO=true\n")
print("Created local ignored demo configuration. User: approver. Keep the password and files private.")
