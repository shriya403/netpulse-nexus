import { createContext, useContext, useState, type ReactNode } from "react";
import type { Investigation, Role } from "./types";

interface AppState {
  caseId: string | null; setCaseId: (id: string | null) => void;
  inv: Investigation | null; setInv: (i: Investigation | null) => void;
  role: Role; setRole: (r: Role) => void;
  go: (screen: string) => void;
}
const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children, go, initialCase = null, initialRole = "viewer" }: { children: ReactNode; go: (s: string) => void; initialCase?: string | null; initialRole?: Role }) {
  const [caseId, setCaseIdRaw] = useState<string | null>(initialCase);
  const [inv, setInv] = useState<Investigation | null>(null);
  const [role, setRole] = useState<Role>(initialRole);       // least privilege by default
  const setCaseId = (id: string | null) => { setCaseIdRaw(id); setInv(null); };
  return <Ctx.Provider value={{ caseId, setCaseId, inv, setInv, role, setRole, go }}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppProvider missing");
  return v;
}

/** After approval the final report lacks fields the awaiting report had; keep them for display. */
export function mergeInvestigation(prev: Investigation | null, next: Investigation): Investigation {
  if (!prev) return next;
  return { ...next, report: { ...next.report, hypotheses: next.report.hypotheses ?? prev.report.hypotheses, awaiting: next.report.awaiting ?? prev.report.awaiting } };
}
