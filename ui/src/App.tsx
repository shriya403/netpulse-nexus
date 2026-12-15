import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RefreshCw, Server } from "lucide-react";
import { AnimatePresence, LayoutGroup, MotionConfig } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { AppShell } from "./components/AppShell";
import { PageTransition } from "./components/MotionPrimitives";
import { Badge, ErrorBanner, Panel, StatusChip } from "./components/ui";
import { AuditScreen } from "./screens/Audit";
import { ChangeLabScreen } from "./screens/ChangeLab";
import { DecisionScreen } from "./screens/Decision";
import { EvalScreen } from "./screens/EvalLab";
import { InboxScreen } from "./screens/Inbox";
import { InvestigationScreen } from "./screens/Investigation";
import { KnowledgeScreen } from "./screens/Knowledge";
import { LandingScreen } from "./screens/Landing";
import { RequestsScreen } from "./screens/Requests";
import { TwinScreen } from "./screens/TwinExplorer";
import { AppProvider } from "./state";

interface SystemData {
  mode?: string;
  auth?: string;
  collection?: string | null;
  reranker?: string | null;
  services?: Record<string, { ok: boolean | null; configured?: boolean; model?: string }>;
}

function SystemScreen() {
  const [data, setData] = useState<SystemData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = () => {
    setError("");
    setLoading(true);
    fetch("/api/v1/system")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setData(d as SystemData))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(refresh, []);

  const services = Object.entries(data?.services ?? {});

  return (
    <div className="stack">
      <div className="workspace-header">
        <div>
          <div className="row">
            <h1 className="h1">System health</h1>
            {data?.mode && <Badge tone={data.mode === "live" ? "info" : "muted"}>{data.mode} mode</Badge>}
            {data?.auth && <Badge tone="muted">auth: {data.auth}</Badge>}
          </div>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Live probes from the actual application backend. Availability is not a full inference test.
          </p>
        </div>
        <button className="btn btn-primary" onClick={refresh} disabled={loading}>
          <RefreshCw size={14} /> {loading ? "Probing…" : "Refresh services"}
        </button>
      </div>

      <ErrorBanner error={error || null} />

      {services.length > 0 && (
        <div className="kpi-grid">
          {services.map(([name, info]) => {
            const chipKind = info.ok === true ? "ok" : info.ok === false ? "fail" : "warn";
            const chipLabel =
              info.ok === true ? "reachable" : info.ok === false ? "unreachable" : info.configured === false ? "not configured" : "unknown";
            return (
              <div key={name} className="kpi-card">
                <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
                  <span className="mono small" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Server size={13} className="violet-icon" /> {name}
                  </span>
                  <StatusChip kind={chipKind} label={chipLabel} />
                </div>
                <div className="muted small mono">{info.model ?? (info.configured === false ? "Fixture fallback active" : "Connected")}</div>
              </div>
            );
          })}
        </div>
      )}

      <Panel title="Backend telemetry payload" subtitle="Raw probe output from /api/v1/system">
        <pre className="diff">{data ? JSON.stringify(data, null, 2) : "Checking services…"}</pre>
        <p className="muted small" style={{ marginTop: 10 }}>
          For authenticated mode, your browser login limits permissions. The role selector can only reduce authority.
        </p>
      </Panel>
    </div>
  );
}

const SCREENS: [string, string, () => ReactNode][] = [
  ["inbox", "Operations inbox", () => <InboxScreen />],
  ["investigation", "Investigation", () => <InvestigationScreen />],
  ["twin", "Network twin", () => <TwinScreen />],
  ["requests", "Firewall requests", () => <RequestsScreen />],
  ["change", "Change lab", () => <ChangeLabScreen />],
  ["decision", "Decision & approval", () => <DecisionScreen />],
  ["knowledge", "Knowledge", () => <KnowledgeScreen />],
  ["eval", "Evaluation lab", () => <EvalScreen />],
  ["audit", "Audit trail", () => <AuditScreen />],
  ["system", "System health", () => <SystemScreen />],
];

function parseHash(): string {
  const raw = location.hash.replace(/^#\/?/, "").trim();
  if (!raw || raw === "welcome") return "landing";
  return raw;
}

function RouterShell() {
  const [route, setRoute] = useState<string>(() => parseHash());
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      const saved = localStorage.getItem("netpulse-theme");
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("netpulse-theme", theme);
    } catch {
      /* ignore storage restrictions */
    }
  }, [theme]);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = (screen: string) => {
    location.hash = screen === "landing" ? "#/" : `#/${screen}`;
  };

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const activeScreen = SCREENS.find(([k]) => k === route);
  const showLanding = route === "landing" || !activeScreen;

  return (
    <LayoutGroup>
      <AnimatePresence mode="wait">
        {showLanding ? (
          <PageTransition key="landing-page" routeKey="landing">
            <LandingScreen onEnterWorkspace={(s) => navigate(s)} theme={theme} onToggleTheme={toggleTheme} />
          </PageTransition>
        ) : (
          <AppShell
            key="app-shell"
            currentScreen={activeScreen[0]}
            theme={theme}
            onToggleTheme={toggleTheme}
            onOpenLanding={() => navigate("landing")}
          >
            <AnimatePresence mode="wait">
              <PageTransition key={activeScreen[0]} routeKey={activeScreen[0]}>
                {activeScreen[2]()}
              </PageTransition>
            </AnimatePresence>
          </AppShell>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}

export default function App() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
      })
  );
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={client}>
        <AppProvider
          go={(s) => {
            location.hash = `#/${s}`;
          }}
        >
          <RouterShell />
        </AppProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
