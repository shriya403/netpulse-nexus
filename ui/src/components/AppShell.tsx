import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Command,
  FileCode2,
  FlaskConical,
  GitBranch,
  History,
  Inbox,
  Menu,
  Moon,
  Network,
  ShieldAlert,
  Sun,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import { useApp } from "../state";
import { CommandPalette, type NavItem } from "./CommandPalette";
import { NexusMark } from "./NexusMark";

export const WORKSPACE_NAV: NavItem[] = [
  { id: "inbox", label: "Operations inbox", group: "Operations", hint: "30 synthetic incidents" },
  { id: "investigation", label: "Investigation", group: "Operations", hint: "LangGraph RCA studio" },
  { id: "twin", label: "Network twin", group: "Architecture & Policy", hint: "Nexus canvas & ACLs" },
  { id: "requests", label: "Firewall requests", group: "Architecture & Policy", hint: "Least-privilege openings" },
  { id: "change", label: "Change lab", group: "Architecture & Policy", hint: "Mode B diff & verify" },
  { id: "decision", label: "Decision & approval", group: "Architecture & Policy", hint: "Hash-bound sign-off" },
  { id: "knowledge", label: "Knowledge", group: "Research & Governance", hint: "Hybrid RAG & quarantine" },
  { id: "eval", label: "Evaluation lab", group: "Research & Governance", hint: "Benchmarks & limits" },
  { id: "audit", label: "Audit trail", group: "Research & Governance", hint: "Tamper-evident events" },
  { id: "system", label: "System health", group: "Research & Governance", hint: "Backend service probes" },
];

const ICONS: Record<string, ReactNode> = {
  inbox: <Inbox size={15} />,
  investigation: <ShieldAlert size={15} />,
  twin: <Network size={15} />,
  requests: <GitBranch size={15} />,
  change: <FileCode2 size={15} />,
  decision: <CheckCircle2 size={15} />,
  knowledge: <BookOpen size={15} />,
  eval: <FlaskConical size={15} />,
  audit: <History size={15} />,
  system: <Activity size={15} />,
};

interface AppShellProps {
  currentScreen: string;
  children: ReactNode;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenLanding: () => void;
}

export function AppShell({ currentScreen, children, theme, onToggleTheme, onOpenLanding }: AppShellProps) {
  const { caseId, setCaseId, role, go } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  const health = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    staleTime: 60_000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [currentScreen]);

  const currentNav = WORKSPACE_NAV.find((n) => n.id === currentScreen) ?? WORKSPACE_NAV[0];
  const groups = ["Operations", "Architecture & Policy", "Research & Governance"];

  const navContent = (
    <div className="rail-inner">
      <div className="rail-header">
        <button className="brand-btn" onClick={onOpenLanding} title="Return to welcome story">
          <motion.div layoutId="nexus-brand-mark">
            <NexusMark size={26} />
          </motion.div>
          <div className="brand-text">
            <span className="brand-name">NETPULSE NEXUS</span>
            <span className="brand-sub mono">SIMULATION WORKSPACE</span>
          </div>
        </button>
      </div>

      <div className="rail-groups">
        {groups.map((grp) => (
          <div key={grp} className="rail-group">
            <div className="rail-group-title mono">{grp}</div>
            {WORKSPACE_NAV.filter((item) => item.group === grp).map((item) => {
              const active = item.id === currentScreen;
              return (
                <a
                  key={item.id}
                  href={`#/${item.id}`}
                  aria-current={active ? "page" : undefined}
                  className={`navlink ${active ? "active" : ""}`}
                >
                  {active && <motion.span layoutId="active-nav-pill" className="navlink-indicator" aria-hidden="true" />}
                  <span className="navlink-icon" aria-hidden="true">{ICONS[item.id]}</span>
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        ))}
      </div>

      <div className="rail-foot">
        <div className="rail-meta-row">
          <span className="muted">Incident</span>
          <span className="mono">{caseId ?? "none"}</span>
        </div>
        <div className="rail-meta-row">
          <span className="muted">Authority</span>
          <span className={`mono ${role === "approver" ? "text-mint" : ""}`}>{role}</span>
        </div>
        <div className="rail-sim-note mono" role="note">
          SYNTHETIC DATA · SIMULATION ONLY · RECOMMENDATION-ONLY
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-shell">
      {/* Desktop rail */}
      <nav className="rail" aria-label="Workspaces">
        {navContent}
      </nav>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="mobile-drawer-backdrop" onClick={() => setDrawerOpen(false)} role="presentation">
            <motion.nav
              className="mobile-drawer"
              aria-label="Mobile workspaces"
              onClick={(e) => e.stopPropagation()}
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mobile-drawer-close">
                <button className="icon-btn" onClick={() => setDrawerOpen(false)} aria-label="Close navigation">
                  <X size={16} />
                </button>
              </div>
              {navContent}
            </motion.nav>
          </div>
        )}
      </AnimatePresence>

      {/* Main operational column */}
      <div className="app-content-col">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={16} />
            </button>
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <button className="crumb-root" onClick={onOpenLanding}>
                Nexus
              </button>
              <span className="crumb-sep" aria-hidden="true">/</span>
              <span className="crumb-group muted">{currentNav.group}</span>
              <span className="crumb-sep" aria-hidden="true">/</span>
              <span className="crumb-current">{currentNav.label}</span>
              {caseId && ["investigation", "twin", "decision", "audit"].includes(currentScreen) && (
                <>
                  <span className="crumb-sep" aria-hidden="true">/</span>
                  <span className="crumb-case mono">{caseId}</span>
                </>
              )}
            </nav>
          </div>

          <div className="topbar-right">
            <button
              className="cmd-trigger"
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
            >
              <Command size={13} />
              <span className="cmd-trigger-text">Jump or search…</span>
              <span className="kbd">⌘K</span>
            </button>

            <a href="#/system" className="health-pill" title="Integrated backend service status">
              <span className={`health-dot ${health.isError ? "bad" : health.data ? "ok" : "warn"}`} aria-hidden="true" />
              <span className="mono small">
                {health.data ? `${(health.data as { mode?: string }).mode ?? "fixture"} · ${health.data.cases} cases` : "checking…"}
              </span>
            </a>

            <button
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "Daylight" : "Obsidian"} theme`}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main className="main" id="main">
          {children}
        </main>
      </div>

      <AnimatePresence>
        {cmdOpen && (
          <CommandPalette
            open={cmdOpen}
            onClose={() => setCmdOpen(false)}
            screens={WORKSPACE_NAV}
            onNavigate={go}
            onSelectCase={setCaseId}
            onOpenLanding={onOpenLanding}
            theme={theme}
            onToggleTheme={onToggleTheme}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
