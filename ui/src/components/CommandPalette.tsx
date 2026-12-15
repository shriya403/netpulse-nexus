import { useQuery } from "@tanstack/react-query";
import { Search, Terminal, ArrowRight, Moon, Sun, Home } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { MOTION_TIMING } from "./MotionPrimitives";

export interface NavItem {
  id: string;
  label: string;
  group: string;
  hint: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  screens: NavItem[];
  onNavigate: (screen: string) => void;
  onSelectCase: (caseId: string) => void;
  onOpenLanding: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

interface CommandEntry {
  key: string;
  label: string;
  meta: string;
  group: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  screens,
  onNavigate,
  onSelectCase,
  onOpenLanding,
  theme,
  onToggleTheme,
}: CommandPaletteProps) {
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const casesQuery = useQuery({
    queryKey: ["cases"],
    queryFn: api.cases,
    enabled: open,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandEntry[]>(() => {
    const base: CommandEntry[] = [
      ...screens.map((s) => ({
        key: `nav-${s.id}`,
        label: s.label,
        meta: s.hint,
        group: "Workspaces",
        run: () => {
          onNavigate(s.id);
          onClose();
        },
      })),
      {
        key: "act-landing",
        label: "Return to Cinematic Welcome",
        meta: "Overview & 5-chapter story",
        group: "Actions",
        run: () => {
          onOpenLanding();
          onClose();
        },
      },
      {
        key: "act-theme",
        label: `Switch to ${theme === "dark" ? "Daylight" : "Obsidian"} theme`,
        meta: "Toggle color palette",
        group: "Actions",
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      ...(casesQuery.data ?? []).slice(0, 12).map((c) => ({
        key: `case-${c.case_id}`,
        label: `${c.case_id} — ${c.ticket}`,
        meta: `${c.split} split · open investigation`,
        group: "Incidents",
        run: () => {
          onSelectCase(c.case_id);
          onNavigate("investigation");
          onClose();
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((x) => x.label.toLowerCase().includes(q) || x.meta.toLowerCase().includes(q) || x.group.toLowerCase().includes(q));
  }, [screens, casesQuery.data, query, theme, onNavigate, onSelectCase, onOpenLanding, onToggleTheme, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="cmd-backdrop" onClick={onClose} role="presentation">
      <motion.div
        className="cmd-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.97, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -6 }}
        transition={reduce ? { duration: 0 } : MOTION_TIMING.panel}
      >
        <div className="cmd-input-row">
          <Search size={15} className="muted" aria-hidden="true" />
          <input
            ref={inputRef}
            className="cmd-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace, incident ID (INC-000), or action…"
            aria-label="Search commands"
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="cmd-list" role="listbox" aria-label="Command results">
          {items.length === 0 ? (
            <div className="cmd-empty muted">No matching commands or incidents.</div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={`cmd-item ${idx === activeIdx ? "active" : ""}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={item.run}
              >
                <div className="cmd-item-left">
                  {item.group === "Actions" ? (
                    item.key === "act-theme" ? (theme === "dark" ? <Sun size={14} /> : <Moon size={14} />) : <Home size={14} />
                  ) : (
                    <Terminal size={14} />
                  )}
                  <span className="cmd-item-label">{item.label}</span>
                </div>
                <div className="cmd-item-right">
                  <span className="mono small muted">{item.meta}</span>
                  <ArrowRight size={12} className="muted" />
                </div>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
