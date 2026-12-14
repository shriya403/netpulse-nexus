# NETPULSE UI

    cd ui && npm install
    npm run dev                  # http://localhost:5173/ui/  (proxies /api to http://127.0.0.1:8000)
    npm test                     # component + screen tests (stubbed fetch)
    npm run build                # type-check + production build into ../src/netpulse/api/static/ui
    # contract tests against a live backend:
    uvicorn netpulse.api.app:app --port 8765 &
    NETPULSE_API=http://127.0.0.1:8765 npx vitest run src/test/contract.test.tsx

Verified in the authoring sandbox: type-check, 17 stubbed tests, 4 live-backend contract tests, production build, FastAPI serving the built assets.
NOT verified: visual review in a real browser, cross-browser behaviour, screen-reader testing, the React Flow graph rendering (jsdom cannot lay it out).
