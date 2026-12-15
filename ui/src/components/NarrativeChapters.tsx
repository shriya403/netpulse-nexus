import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { EASE_EDITORIAL } from "./MotionPrimitives";

interface ChapterSpec {
  num: string;
  title: string;
  subtitle: string;
  body: string;
  badge: string;
  renderScene: (reduced: boolean) => JSX.Element;
}

const CHAPTERS: ChapterSpec[] = [
  {
    num: "01",
    title: "The Invisible Infrastructure",
    subtitle: "Every packet traverses unseen boundaries.",
    body: "Enterprise connectivity depends on layered trust zones—client subnets, distribution switches, application compute, core firewall rule chains, and restricted data tiers. NETPULSE NEXUS maps those relationships into an explicit graph model before a single packet is touched.",
    badge: "ILLUSTRATIVE NARRATIVE · TOPOLOGY MODEL",
    renderScene: () => (
      <svg viewBox="0 0 460 220" fill="none" className="chapter-svg" role="img" aria-label="Chapter 1 illustration of interconnected infrastructure tiers">
        <g stroke="rgba(152,117,245,0.22)" strokeWidth="1">
          <line x1="60" y1="110" x2="400" y2="110" strokeDasharray="3 4" />
          <line x1="120" y1="55" x2="230" y2="110" />
          <line x1="120" y1="165" x2="230" y2="110" />
          <line x1="230" y1="110" x2="345" y2="110" stroke="#76E6D2" strokeOpacity="0.55" strokeWidth="1.6" />
        </g>
        {[
          { x: 46, y: 36, label: "app-01", sub: "10.1.1.10", c: "#9875F5" },
          { x: 46, y: 146, label: "corp-pc", sub: "10.1.2.50", c: "#9875F5" },
          { x: 142, y: 58, label: "sw-app", sub: "switch", c: "#76E6D2" },
          { x: 142, y: 128, label: "sw-corp", sub: "switch", c: "#9875F5" },
          { x: 224, y: 88, label: "fw-core", sub: "policy gate", c: "#E5A93B" },
          { x: 318, y: 88, label: "sw-db", sub: "switch", c: "#76E6D2" },
          { x: 394, y: 88, label: "db-01", sub: "10.1.3.10", c: "#76E6D2" },
        ].map((n) => (
          <g key={n.label}>
            <rect x={n.x - 30} y={n.y - 16} width="60" height="32" rx="6" fill="#171322" stroke={n.c} strokeOpacity="0.55" />
            <text x={n.x} y={n.y - 1} textAnchor="middle" fill="#F2EFF9" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {n.label}
            </text>
            <text x={n.x} y={n.y + 10} textAnchor="middle" fill="#AAA4B8" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
              {n.sub}
            </text>
          </g>
        ))}
      </svg>
    ),
  },
  {
    num: "02",
    title: "When a Signal Breaks",
    subtitle: "First-match rules silently sever production paths.",
    body: "An overbroad deny rule or a stale port sequence at fw-core quietly drops application-to-database handshakes while health checks still look green. The twin pinpoints the exact blocking device and sequence number.",
    badge: "ILLUSTRATIVE NARRATIVE · INTERRUPTED PATH",
    renderScene: (reduced) => (
      <svg viewBox="0 0 460 220" fill="none" className="chapter-svg" role="img" aria-label="Chapter 2 illustration of a blocked firewall path at fw-core rule 5">
        <path d="M 62 110 L 208 110" stroke="#76E6D2" strokeWidth="2" strokeOpacity="0.65" />
        <path d="M 252 110 L 398 110" stroke="#E86B78" strokeWidth="2" strokeDasharray="5 5" strokeOpacity="0.65" />
        <rect x="30" y="88" width="76" height="44" rx="7" fill="#171322" stroke="#76E6D2" strokeOpacity="0.5" />
        <text x="68" y="108" textAnchor="middle" fill="#F2EFF9" fontSize="10" fontFamily="JetBrains Mono, monospace">app-01</text>
        <text x="68" y="121" textAnchor="middle" fill="#76E6D2" fontSize="8" fontFamily="JetBrains Mono, monospace">SYN :5432</text>

        <g>
          <rect x="182" y="76" width="96" height="68" rx="8" fill="#24141C" stroke="#E86B78" strokeWidth="1.5" />
          <text x="230" y="100" textAnchor="middle" fill="#F2EFF9" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">fw-core</text>
          <text x="230" y="116" textAnchor="middle" fill="#E86B78" fontSize="9" fontFamily="JetBrains Mono, monospace">RULE 5 · DENY</text>
          <text x="230" y="130" textAnchor="middle" fill="#AAA4B8" fontSize="7.5" fontFamily="JetBrains Mono, monospace">0.0.0.0/0 → :5432</text>
          {!reduced && (
            <motion.circle
              cx="230"
              cy="110"
              r="38"
              stroke="#E86B78"
              strokeWidth="1"
              fill="none"
              initial={{ scale: 0.9, opacity: 0.55 }}
              animate={{ scale: 1.18, opacity: 0 }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
            />
          )}
        </g>

        <rect x="354" y="88" width="76" height="44" rx="7" fill="#171322" stroke="rgba(242,239,249,0.16)" />
        <text x="392" y="108" textAnchor="middle" fill="#AAA4B8" fontSize="10" fontFamily="JetBrains Mono, monospace">db-01</text>
        <text x="392" y="121" textAnchor="middle" fill="#E86B78" fontSize="8" fontFamily="JetBrains Mono, monospace">UNREACHABLE</text>
      </svg>
    ),
  },
  {
    num: "03",
    title: "Intelligence Investigates",
    subtitle: "Grounded evidence retrieval with prompt-injection quarantine.",
    body: "Redacted syslog lines, recent change history, and versioned runbooks converge into the LangGraph investigation pipeline. Untrusted or poisoned documents are quarantined at document scope—never passed to the model and never cited.",
    badge: "ILLUSTRATIVE NARRATIVE · EVIDENCE PIPELINE",
    renderScene: () => (
      <svg viewBox="0 0 460 220" fill="none" className="chapter-svg" role="img" aria-label="Chapter 3 illustration of redacted logs and runbooks flowing to investigation engine">
        {/* Left inputs */}
        <rect x="24" y="34" width="136" height="36" rx="6" fill="#171322" stroke="#9875F5" strokeOpacity="0.45" />
        <text x="92" y="55" textAnchor="middle" fill="#F2EFF9" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Redacted Syslogs</text>

        <rect x="24" y="92" width="136" height="36" rx="6" fill="#171322" stroke="#76E6D2" strokeOpacity="0.5" />
        <text x="92" y="113" textAnchor="middle" fill="#F2EFF9" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Runbooks (BM25/RRF)</text>

        <rect x="24" y="150" width="136" height="36" rx="6" fill="#241C14" stroke="#E5A93B" strokeOpacity="0.6" strokeDasharray="3 3" />
        <text x="92" y="171" textAnchor="middle" fill="#E5A93B" fontSize="9" fontFamily="JetBrains Mono, monospace">Quarantined (Blocked)</text>

        {/* Converging traces */}
        <path d="M 160 52 C 205 52, 200 110, 240 110" stroke="#9875F5" strokeWidth="1.6" />
        <path d="M 160 110 L 240 110" stroke="#76E6D2" strokeWidth="1.8" />
        <path d="M 160 168 L 195 168" stroke="#E5A93B" strokeWidth="1.4" strokeDasharray="3 3" />
        <line x1="195" y1="158" x2="205" y2="178" stroke="#E86B78" strokeWidth="1.8" />

        {/* Central reasoning node */}
        <rect x="240" y="74" width="194" height="72" rx="9" fill="#1E1831" stroke="#9875F5" strokeWidth="1.4" />
        <text x="337" y="101" textAnchor="middle" fill="#F2EFF9" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          LangGraph Investigation
        </text>
        <text x="337" y="118" textAnchor="middle" fill="#76E6D2" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          Hypotheses · Citations · Abstain Gate
        </text>
        <text x="337" y="133" textAnchor="middle" fill="#AAA4B8" fontSize="8" fontFamily="JetBrains Mono, monospace">
          Model rationale kept separate
        </text>
      </svg>
    ),
  },
  {
    num: "04",
    title: "Verify Before You Change",
    subtitle: "The deterministic twin never guesses about policy.",
    body: "Every candidate ACL change—and unsafe alternatives like permit-any—is compiled into a candidate snapshot and checked deterministically against every required and forbidden flow. Policy violations fail closed before reaching an approver.",
    badge: "ILLUSTRATIVE NARRATIVE · TWIN VERIFICATION",
    renderScene: () => (
      <svg viewBox="0 0 460 220" fill="none" className="chapter-svg" role="img" aria-label="Chapter 4 illustration of candidate verification rejecting unsafe permit-any and passing least-privilege">
        {/* Unsafe candidate */}
        <rect x="26" y="34" width="186" height="58" rx="7" fill="#24141C" stroke="#E86B78" strokeOpacity="0.65" />
        <text x="40" y="56" fill="#E86B78" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">✖ REJECTED ALTERNATIVE</text>
        <text x="40" y="74" fill="#AAA4B8" fontSize="8.5" fontFamily="JetBrains Mono, monospace">permit ip any → db-01</text>

        {/* Safe candidate */}
        <rect x="26" y="122" width="186" height="58" rx="7" fill="#112220" stroke="#76E6D2" strokeOpacity="0.7" />
        <text x="40" y="144" fill="#76E6D2" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">✔ LEAST-PRIVILEGE CANDIDATE</text>
        <text x="40" y="162" fill="#F2EFF9" fontSize="8.5" fontFamily="JetBrains Mono, monospace">~ fw-core rule 5 scoped</text>

        <path d="M 212 151 L 266 110" stroke="#76E6D2" strokeWidth="1.8" />
        <rect x="266" y="68" width="168" height="84" rx="9" fill="#171322" stroke="#76E6D2" strokeWidth="1.4" />
        <text x="350" y="96" textAnchor="middle" fill="#F2EFF9" fontSize="10.5" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          Deterministic Twin
        </text>
        <text x="350" y="114" textAnchor="middle" fill="#76E6D2" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          Required: PASS · Forbidden: BLOCKED
        </text>
        <text x="350" y="132" textAnchor="middle" fill="#AAA4B8" fontSize="8" fontFamily="JetBrains Mono, monospace">
          SHA-256 Candidate Hash Bound
        </text>
      </svg>
    ),
  },
  {
    num: "05",
    title: "Restore With Confidence",
    subtitle: "Human authority bound to immutable verification.",
    body: "Approvers review the exact configuration diff, cryptographic record ID, and twin verdict before deciding. Approved changes apply strictly inside the simulation model, generating a complete, tamper-evident audit trail.",
    badge: "ILLUSTRATIVE NARRATIVE · SIMULATED RECOVERY",
    renderScene: () => (
      <svg viewBox="0 0 460 220" fill="none" className="chapter-svg" role="img" aria-label="Chapter 5 illustration of hash-bound human approval and restored simulated flow">
        <path d="M 70 110 L 390 110" stroke="#76E6D2" strokeWidth="2.2" />
        <rect x="28" y="84" width="84" height="52" rx="7" fill="#171322" stroke="#76E6D2" strokeOpacity="0.6" />
        <text x="70" y="106" textAnchor="middle" fill="#F2EFF9" fontSize="10" fontFamily="JetBrains Mono, monospace">app-01</text>
        <text x="70" y="122" textAnchor="middle" fill="#76E6D2" fontSize="8" fontFamily="JetBrains Mono, monospace">ALLOWED</text>

        <rect x="166" y="70" width="128" height="80" rx="8" fill="#122422" stroke="#76E6D2" strokeWidth="1.5" />
        <text x="230" y="96" textAnchor="middle" fill="#76E6D2" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          APPROVED · HASH OK
        </text>
        <text x="230" y="114" textAnchor="middle" fill="#F2EFF9" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          Approver Gate Satisfied
        </text>
        <text x="230" y="132" textAnchor="middle" fill="#AAA4B8" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
          Applied to simulation only
        </text>

        <rect x="348" y="84" width="84" height="52" rx="7" fill="#171322" stroke="#76E6D2" strokeOpacity="0.6" />
        <text x="390" y="106" textAnchor="middle" fill="#F2EFF9" fontSize="10" fontFamily="JetBrains Mono, monospace">db-01</text>
        <text x="390" y="122" textAnchor="middle" fill="#76E6D2" fontSize="8" fontFamily="JetBrains Mono, monospace">VERIFIED</text>
      </svg>
    ),
  },
];

function ChapterCard({ ch, index }: { ch: ChapterSpec; index: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [14, -14]);

  return (
    <motion.article
      ref={ref}
      className="chapter-row"
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.22 }}
      transition={reduce ? { duration: 0 } : { duration: 0.6, delay: 0.05, ease: EASE_EDITORIAL }}
    >
      <div className="chapter-copy">
        <div className="chapter-kicker">
          <span className="mono chapter-num">CHAPTER {ch.num}</span>
          <span className="chapter-divider" aria-hidden="true" />
          <span className="mono chapter-tag">{ch.badge}</span>
        </div>
        <h3 className="chapter-title">{ch.title}</h3>
        <p className="chapter-subtitle">{ch.subtitle}</p>
        <p className="chapter-body">{ch.body}</p>
      </div>
      <motion.div className="chapter-visual" style={index % 2 === 1 ? { y: yShift } : undefined}>
        {ch.renderScene(Boolean(reduce))}
      </motion.div>
    </motion.article>
  );
}

export function NarrativeChapters({
  onEnterWorkspace,
}: {
  onEnterWorkspace: (screen: string) => void;
}) {
  return (
    <section className="narrative-section" id="narrative" aria-label="Product architecture narrative">
      <div className="narrative-header">
        <div className="mono narrative-eyebrow">SIMULATE · REASON · VERIFY · PROTECT</div>
        <h2 className="narrative-heading">How the invisible network verifies before acting.</h2>
        <p className="narrative-lead">
          All narrative diagrams below are illustrative walkthroughs of the simulation pipeline rather than live network telemetry.
        </p>
      </div>

      <div className="chapters-stack">
        {CHAPTERS.map((ch, idx) => (
          <ChapterCard key={ch.num} ch={ch} index={idx} />
        ))}
      </div>

      <div className="narrative-cta">
        <div>
          <div className="narrative-cta-title">Ready to inspect the simulated twin?</div>
          <div className="muted">Enter the operational console or jump directly to the Nexus Architecture Canvas.</div>
        </div>
        <div className="row">
          <button className="btn btn-secondary" onClick={() => onEnterWorkspace("twin")}>
            Explore Architecture
          </button>
          <button className="btn btn-primary" onClick={() => onEnterWorkspace("inbox")}>
            Enter the Nexus
          </button>
        </div>
      </div>
    </section>
  );
}
