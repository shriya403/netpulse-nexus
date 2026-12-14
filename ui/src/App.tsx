import { RequestsScreen } from "./screens/Requests";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { AppProvider, useApp } from "./state";
import { AuditScreen } from "./screens/Audit";
import { ChangeLabScreen } from "./screens/ChangeLab";
import { DecisionScreen } from "./screens/Decision";
import { EvalScreen } from "./screens/EvalLab";
import { InboxScreen } from "./screens/Inbox";
import { InvestigationScreen } from "./screens/Investigation";
import { KnowledgeScreen } from "./screens/Knowledge";
import { TwinScreen } from "./screens/TwinExplorer";

function SystemScreen() {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState("");
  const refresh = () => { setError(""); fetch("/api/v1/system").then(r => {if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json();}).then(setData).catch(e => setError(String(e))); };
  useEffect(refresh, []);
  return <div className="stack"><h1 className="h1">System health</h1><p>Live probes from the actual application backend. Availability is not a full inference test.</p><button className="btn primary" onClick={refresh}>Refresh services</button>{error && <p role="alert">{error}</p>}<pre className="code">{data ? JSON.stringify(data, null, 2) : "Checking services…"}</pre><p>For authenticated mode, your browser login limits permissions. The role selector can only reduce authority.</p></div>;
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

function Shell() {
  const { caseId, role, go } = useApp();
  const [screen, setScreen] = useState(() => location.hash.replace("#/", "") || "inbox");
  useEffect(() => { const f = () => setScreen(location.hash.replace("#/", "") || "inbox"); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  void go;
  const cur = SCREENS.find(([k]) => k === screen) ?? SCREENS[0];
  return (
    <div className="shell">
      <div className="banner" role="note">SYNTHETIC DATA · SIMULATION ONLY · RECOMMENDATION-ONLY</div>
      <div className="body">
        <nav className="rail" aria-label="Workspaces">
          <div className="brand">NETPULSE NEXUS<div className="muted small">Simulate. Reason. Verify. Protect.</div></div>
          {SCREENS.map(([k, label]) => (
            <a key={k} href={`#/${k}`} aria-current={k === cur[0] ? "page" : undefined} className="navlink">{label}</a>
          ))}
          <div className="rail-foot muted small">Incident: <span className="mono">{caseId ?? "none"}</span><br />Role: <span className="mono">{role}</span></div>
        </nav>
        <main className="main" id="main">{cur[2]()}</main>
      </div>
    </div>
  );
}

export default function App() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  return (
    <QueryClientProvider client={client}>
      <AppProvider go={(s) => { location.hash = `#/${s}`; }}>
        <Shell />
      </AppProvider>
    </QueryClientProvider>
  );
}
