# NETPULSE NEXUS — Design System & Visual Architecture (`DESIGN.md`)

**Product:** NETPULSE NEXUS
**Concept:** *The Invisible Network*
**Primary Headline:** *Intelligence for an interconnected world.*
**Tagline:** *See the unseen. Verify the unknown.*
**Philosophy:** *Simulate. Reason. Verify. Protect.*

---

## 1. Before-State Audit Summary

Visual inspection of the existing UI on the isolated fixture backend (`http://127.0.0.1:8765/`) revealed nine structural and aesthetic gaps:
1. **No product entry experience:** Drops directly into an unstyled dark-blue table (`#0b1626` / `#13233a`) with a loud amber banner and zero architectural storytelling.
2. **Generic admin styling:** Royal-blue (`#2563eb` / `#1d4ed8`) buttons, system sans-serif typography, heavy borders, and an injected `/live-status.js` overlay widget.
3. **Broken responsive & grid geometry:** 6-cell `AnswerStrip` wraps 5+1 leaving 4 empty cells; `#/investigation` overflows horizontally at `1440px`; `#/twin` blows out to `847px` wide in a `390px` mobile viewport; mobile sidebar dumps 10 vertical links into a tall wrapping block.
4. **Knowledge table blowout:** Unbreakable single-line `QUARANTINED` badge stretches the `Trust` column to >600px, crushing `Doc` and `Excerpt` columns off-screen.
5. **Network Twin canvas:** Flat rectangular boxes with top/bottom handles on a horizontal layout produce looping S-curve edges; glaring white `<Controls />` panel sits atop `corp-pc`; no device icons, detail drawer, or legend.
6. **Evaluation Lab legibility:** White metric values straddle bright blue progress bar edges; inconsistent decimal formatting; no comparative chart visualization.
7. **Zero motion choreography:** Instantaneous route swaps with no coordinated transitions, scroll narrative, or reduced-motion primitives.

---

## 2. Color System & Semantic Tokens

### Dark Theme — *Midnight Obsidian* (Default)
| Token | Hex / Value | Role |
|---|---|---|
| `--bg-canvas` | `#0B0912` | Primary obsidian canvas & hero stage |
| `--bg-surface` | `#171322` | Deep violet panels, cards, drawers |
| `--bg-elevated` | `#211B31` | Elevated popovers, command palette, active rows |
| `--bg-plum` | `#29233A` | Graphite plum interactive hover & secondary controls |
| `--border-hairline` | `rgba(242, 239, 249, 0.09)` | 1px structural dividers & card hairlines |
| `--border-focus` | `rgba(152, 117, 245, 0.45)` | Focus rings & active node strokes |
| `--accent-violet` | `#9875F5` | Signal violet — primary actions, active paths, brand mark |
| `--accent-mint` | `#76E6D2` | Data mint — verified paths, allowed flows, healthy telemetry |
| `--text-primary` | `#F2EFF9` | Moonlight — primary headlines and body copy |
| `--text-muted` | `#AAA4B8` | Muted lavender-grey — metadata, labels, captions |
| `--status-warn` | `#E5A93B` | Warm amber — simulation labels, quarantined docs, caution |
| `--status-bad` | `#E86B78` | Restrained rose-red — blocked flows, policy violations, diffs |

### Light Theme — *Daylight Architectural* (Accessible Toggle)
| Token | Hex / Value | Role |
|---|---|---|
| `--bg-canvas` | `#F7F6FB` | Soft architectural alabaster canvas |
| `--bg-surface` | `#FFFFFF` | Pure crisp panel surfaces |
| `--bg-elevated` | `#F0EDF8` | Subtle violet-tinted headers & hover surfaces |
| `--bg-plum` | `#E6E1F5` | Secondary interactive surfaces |
| `--border-hairline` | `rgba(20, 16, 33, 0.10)` | Clean 1px structural borders |
| `--accent-violet` | `#6D48D6` | Accessible high-contrast violet on light surfaces |
| `--accent-mint` | `#0D8A76` | Accessible high-contrast teal-mint for verified states |
| `--text-primary` | `#141021` | Deep obsidian ink |
| `--text-muted` | `#5B5470` | Accessible muted slate-violet |

**Strict semantic restraint:** Warm amber and restrained red are reserved exclusively for meaningful warnings, blocked paths, quarantine flags, policy violations, and `-` diff lines—never decorative glow.

---

## 3. Typography & Hierarchy

- **Display / Brand Headlines:** `Space Grotesk`, tight tracking (`-0.03em` hero, `-0.02em` page headings).
- **Interface & Body Copy:** `Inter` / `Geist` fallback stack, clean `14px` base (`1.5` line height), `12px–13px` dense operational tables.
- **Technical Data & Telemetry:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` for IPs, ports, rule sequences, SHA-256 candidate hashes, logs, diffs, and evaluation metrics.

---

## 4. Brand Symbol & Illustration Language

- **Nexus Symbol (`NexusMark`):** A minimal geometric emblem depicting four peripheral infrastructure vertices converging through fine hairlines onto a rotated verified diamond core (`#9875F5` ring + `#76E6D2` core lock).
- **Isometric Infrastructure World (`HeroIsometricScene`):** Architectural isometric SVG composition showing segmented tiers (`Client Edge`, `App Compute`, `Core Firewall Gate`, `Database Vault`), interconnected by fiber-optic paths with restrained, reduced-motion-safe packet pulses.
- **5-Chapter Scroll Narrative:** Each chapter pairs editorial copy with a dedicated SVG architectural composition and an explicit `ILLUSTRATIVE NARRATIVE · NOT LIVE TELEMETRY` label.

---

## 5. Spatial & Workspace Architecture

1. **Cinematic Welcome (`/`, `#/`):** Full-viewport hero with refined top nav, isometric network landscape, primary CTAs (*Enter the Nexus*, *Explore Architecture*), simulation disclaimer, and 5-chapter scroll storytelling. Direct workspace routes (`#/inbox`, `#/twin`, etc.) bypass the landing page immediately.
2. **Operational Shell:** Collapsible mobile drawer + `228px` desktop rail, unified top bar with context-aware breadcrumbs, `⌘K` Command Palette, active incident/role indicators, theme toggle, and integrated live/fixture service indicator (replacing the injected `/live-status.js` overlay).
3. **Nexus Architecture Canvas (`#/twin`):** Centerpiece React Flow canvas on a midnight-violet dotted grid with custom architectural device nodes (horizontal left/right handles), node inspection drawer, topology legend, and animated traffic restricted strictly to verified simulation flows.
4. **AI Investigation Studio (`#/investigation`):** 3×2 balanced summary grid, 6-stage recorded LangGraph workflow stepper, evidence timeline, and clear visual separation between *Model-Generated Rationale* and *Deterministic Twin Verification*.
5. **Change Lab & Firewall Requests (`#/change`, `#/requests`):** Split-pane config diff editor, reachability comparison, cryptographic hash binding, and human approval controls.
6. **Knowledge Explorer (`#/knowledge`):** Split-pane editorial search, wrapping quarantine pills, document inspection drawer, and authorized runbook ingestion.
7. **Evaluation Lab (`#/eval`):** Measured retrieval & RCA charts (Recharts) paired with exact tabular metrics, 95% CIs, safety counts, latency P50/P95, and transparent scientific limitations.

---

## 6. Motion Choreography (`motion/react`)

- Wrapped globally in `<MotionConfig reducedMotion="user">` and `<LayoutGroup>`.
- **Micro-feedback:** `140ms` (`[0.22, 1, 0.36, 1]`).
- **Drawers & Command Palette:** `240–320ms`.
- **Landing → Workspace & Route Transitions:** `320ms` opacity + subtle scale/translate (`y: 6 -> 0`).
- **Scroll Chapters:** `useScroll` / `useTransform` parallax + `whileInView` (`600ms`), gracefully disabled when `prefers-reduced-motion: reduce` is active.
