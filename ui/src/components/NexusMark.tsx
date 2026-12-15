/**
 * Custom NETPULSE NEXUS brand mark and architectural device icons.
 * Original vector geometry — interconnected perimeter vertices converging on a verified signal core.
 */

export function NexusMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="32" height="32" rx="8" fill="var(--bg-elevated)" stroke="var(--accent-violet-border)" strokeWidth="1.25" />
      {/* Interconnected architectural traces */}
      <path
        d="M9 11L18 18M27 11L18 18M9 25L18 18M27 25L18 18M9 11V25M27 11V25"
        stroke="var(--accent-violet)"
        strokeOpacity="0.6"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {/* Perimeter nodes */}
      <circle cx="9" cy="11" r="2.2" fill="var(--bg-canvas)" stroke="var(--accent-violet)" strokeWidth="1.35" />
      <circle cx="27" cy="11" r="2.2" fill="var(--bg-canvas)" stroke="var(--accent-violet)" strokeWidth="1.35" />
      <circle cx="9" cy="25" r="2.2" fill="var(--bg-canvas)" stroke="var(--accent-violet)" strokeWidth="1.35" />
      <circle cx="27" cy="25" r="2.2" fill="var(--bg-canvas)" stroke="var(--accent-violet)" strokeWidth="1.35" />
      {/* Verified central diamond signal */}
      <path d="M18 12.2L23.8 18L18 23.8L12.2 18L18 12.2Z" fill="var(--bg-canvas)" stroke="var(--accent-mint)" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="2" fill="var(--accent-mint)" />
    </svg>
  );
}

/** Architectural SVG icon tailored to each network device kind. */
export function DeviceGlyph({ kind, blocked = false }: { kind: string; blocked?: boolean }) {
  const stroke = blocked ? "var(--status-bad)" : kind === "firewall" ? "var(--status-warn)" : kind === "database" ? "var(--accent-mint)" : "var(--accent-violet)";

  if (kind === "firewall") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.8L19.5 6V12.2C19.5 16.7 16.3 20.3 12 21.6C7.7 20.3 4.5 16.7 4.5 12.2V6L12 2.8Z" stroke={stroke} strokeWidth="1.5" fill="var(--bg-canvas)" />
        <path d="M8.5 10.5H15.5M8.5 13.8H15.5M12 7.5V16.8" stroke={stroke} strokeWidth="1.2" strokeOpacity="0.85" />
      </svg>
    );
  }
  if (kind === "database") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <ellipse cx="12" cy="6.5" rx="7" ry="2.6" stroke={stroke} strokeWidth="1.5" fill="var(--bg-canvas)" />
        <path d="M5 6.5V17.5C5 18.9 8.1 20.1 12 20.1C15.9 20.1 19 18.9 19 17.5V6.5" stroke={stroke} strokeWidth="1.5" />
        <path d="M5 12C5 13.4 8.1 14.6 12 14.6C15.9 14.6 19 13.4 19 12" stroke={stroke} strokeWidth="1.2" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (kind === "switch") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="6.5" width="18" height="11" rx="2.5" stroke={stroke} strokeWidth="1.5" fill="var(--bg-canvas)" />
        <path d="M7 10.5H13M11 10.5L12.8 9M17 13.5H11M13 13.5L11.2 15" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="17.5" cy="10" r="1" fill="var(--accent-mint)" />
      </svg>
    );
  }
  if (kind === "router") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke={stroke} strokeWidth="1.5" fill="var(--bg-canvas)" />
        <path d="M7.5 12H16.5M12 7.5V16.5M14.5 9.5L16.5 12L14.5 14.5M9.5 9.5L7.5 12L9.5 14.5" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="4" width="15" height="6.5" rx="1.6" stroke={stroke} strokeWidth="1.45" fill="var(--bg-canvas)" />
      <rect x="4.5" y="13.5" width="15" height="6.5" rx="1.6" stroke={stroke} strokeWidth="1.45" fill="var(--bg-canvas)" />
      <circle cx="8" cy="7.25" r="1" fill="var(--accent-mint)" />
      <circle cx="8" cy="16.75" r="1" fill={stroke} />
      <path d="M12 7.25H16.5M12 16.75H16.5" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
