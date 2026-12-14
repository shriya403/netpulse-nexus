import type { ReactNode } from "react";
import { ProblemError } from "../api";

export function Panel({ title, children, label, className = "" }: { title: string; children: ReactNode; label?: string; className?: string }) {
  return (
    <section className={`panel ${className}`} aria-label={label ?? title}>
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}

export function Badge({ tone = "info", children }: { tone?: "info" | "warn" | "ok" | "bad" | "muted"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

const CHIPS: Record<string, { icon: string; cls: string }> = {
  pass: { icon: "✔", cls: "ok" }, allowed: { icon: "✔", cls: "ok" }, ok: { icon: "✔", cls: "ok" },
  fail: { icon: "✖", cls: "bad" }, blocked: { icon: "✖", cls: "bad" }, violation: { icon: "✖", cls: "bad" },
  pending: { icon: "…", cls: "warn" }, warn: { icon: "▲", cls: "warn" }, info: { icon: "●", cls: "info" },
};
/** Status is always icon + text, never colour alone. */
export function StatusChip({ kind, label }: { kind: keyof typeof CHIPS | string; label: string }) {
  const c = CHIPS[kind] ?? CHIPS.info;
  return <span className={`chip chip-${c.cls}`}><span aria-hidden="true">{c.icon}</span> {label}</span>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty" role="status"><strong>{title}</strong>{children && <div className="muted">{children}</div>}</div>;
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;
  const p = error instanceof ProblemError ? error : null;
  return (
    <div className="error" role="alert">
      <strong>{p ? p.title : "Error"}</strong>
      <div>{p ? p.detail : error instanceof Error ? error.message : String(error)}</div>
      {p?.requestId && <div className="mono muted">request id: {p.requestId}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return <div className="skeleton" aria-busy="true" aria-label="Loading">{Array.from({ length: lines }, (_, i) => <div key={i} className="sk-line" />)}</div>;
}

export interface Column<T> { header: string; render: (row: T) => ReactNode; className?: string }
export function DataTable<T>({ columns, rows, caption, rowClass, empty = "No rows" }: {
  columns: Column<T>[]; rows: T[]; caption: string; rowClass?: (row: T) => string; empty?: string;
}) {
  if (rows.length === 0) return <EmptyState title={empty} />;
  return (
    <div className="table-wrap">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{columns.map((c) => <th key={c.header} scope="col">{c.header}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={rowClass?.(r) ?? ""}>{columns.map((c) => <td key={c.header} className={c.className}>{c.render(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Diff lines come from the backend as '+ ...', '- ...', '~ ...'. Prefix words keep meaning without colour. */
export function DiffView({ lines }: { lines: string[] }) {
  if (lines.length === 0) return <EmptyState title="No configuration differences" />;
  return (
    <pre className="diff" aria-label="Configuration difference">
      {lines.map((l, i) => {
        const k = l.startsWith("+") ? "added" : l.startsWith("-") ? "removed" : "changed";
        return <div key={i} className={`diff-${k}`}><span className="sr-only">{k}: </span>{l}</div>;
      })}
    </pre>
  );
}

export const short = (h: string, n = 16) => (h.length > n ? h.slice(0, n) + "…" : h);
