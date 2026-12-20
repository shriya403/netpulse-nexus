# Zero-paid-service live demonstration (Windows + Docker Desktop)

This is a temporary authenticated sharing workflow, not a permanent hosting service.
Use only synthetic data. The isolated Compose project does not reuse the databases in your
existing NETPULSE or other Docker projects. No public ports are opened for Redis, PostgreSQL,
Qdrant or Ollama. The API binds to Windows loopback port 8020.

## Local acceptance first

From the repository root in CMD, with your existing virtual environment activated:

```cmd
python -m pip install -e ".[dev,live]"
python -m pytest -q
python scripts\prepare_demo.py
ollama list
docker compose --env-file .env.demo -p netpulse-demo up -d --build
docker compose --env-file .env.demo -p netpulse-demo ps
curl http://127.0.0.1:8020/api/v1/health
python scripts\verify_live.py --url http://127.0.0.1:8020
```

`prepare_demo.py` prompts for a NEW approver password. It generates an independent database
password and writes two ignored local files. Do not commit or share them. Keep both files to
reuse the demo database. If you already created the files, skip that command. You must already
have qwen2.5:3b and nomic-embed-text:latest installed in Ollama and reachable from Docker Desktop.
If needed, inspect container logs using
`docker compose --env-file .env.demo -p netpulse-demo logs --tail 100 api`.
Do not disable authentication or bind Ollama to a public interface to fix connectivity.

Open http://127.0.0.1:8020/ and log in as approver with the new password. Run the existing
investigation, reject unsafe changes, and verify that all service checks pass. The live smoke
script writes marked synthetic test records. It does not certify production security.

## Optional temporary HTTPS link

Only after local acceptance passes, install Cloudflare's official cloudflared client if it
is not already installed. In a separate terminal:

```cmd
cloudflared tunnel --url http://127.0.0.1:8020
```

Use the exact HTTPS URL printed in the terminal. Verify it in a private browser window:
the application must ask for authentication and the unauthenticated cases endpoint must
return 401. Follow the same live smoke checks on the actual URL if you choose to share it.
Give only authorized reviewers a demo login privately; never publish credentials in GitHub,
resume or chat. Stop immediately if authentication is missing or sensitive information appears.
The URL is not permanent; it only works when the laptop, Ollama, Compose and tunnel are running.
The tunnel terminates public TLS and forwards to loopback.

Official documentation:
https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/

## Shutdown

Stop cloudflared with Ctrl+C, then if desired stop only the isolated demo stack:

```cmd
docker compose --env-file .env.demo -p netpulse-demo down
```

Do not use `down -v` unless explicitly intending to erase the isolated demo data.
A permanent cloud service would require an independent security review, deployment resources,
durable databases, isolation and a cost decision. This demo is not that service.
