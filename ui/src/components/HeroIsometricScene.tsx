import { motion, useReducedMotion } from "motion/react";
import { EASE_EDITORIAL } from "./MotionPrimitives";

/**
 * Original isometric architectural network landscape for the NETPULSE NEXUS hero.
 * Represents a miniature digital infrastructure world: client edge, app compute tower,
 * distribution switches, central verification firewall gate, and database vault.
 */
export function HeroIsometricScene() {
  const reduce = useReducedMotion();

  const packets = [
    { d: "M 130 220 L 275 162 L 440 232 L 605 168 L 742 225", color: "#76E6D2", delay: 0, dur: 5.4 },
    { d: "M 145 342 L 295 282 L 440 232", color: "#9875F5", delay: 1.6, dur: 4.2 },
    { d: "M 742 225 L 605 168 L 440 232", color: "#9875F5", delay: 2.8, dur: 4.8 },
  ];

  return (
    <div className="hero-stage" aria-label="Illustrative isometric network infrastructure architecture">
      <div className="hero-stage-glow" aria-hidden="true" />
      <svg
        viewBox="0 0 880 480"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="hero-iso-svg"
        role="img"
        aria-label="Isometric illustration of interconnected network tiers, switches, firewall gate, and database vault"
      >
        <defs>
          <radialGradient id="nx-core-bloom" cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#9875F5" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#76E6D2" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0B0912" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="nx-fiber-mint" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9875F5" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#76E6D2" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#76E6D2" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="nx-fiber-violet" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9875F5" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#9875F5" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#76E6D2" stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id="nx-tower-top" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2E2646" />
            <stop offset="100%" stopColor="#1D172E" />
          </linearGradient>
          <linearGradient id="nx-gate-glass" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9875F5" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#171322" stopOpacity="0.88" />
          </linearGradient>
          <filter id="nx-soft-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Atmospheric radial light */}
        <ellipse cx="440" cy="235" rx="370" ry="185" fill="url(#nx-core-bloom)" />

        {/* Perspective architectural grid plane */}
        <g stroke="#9875F5" strokeOpacity="0.11" strokeWidth="1">
          <path d="M 440 42 L 820 232 L 440 422 L 60 232 Z" fill="rgba(23, 19, 34, 0.45)" strokeOpacity="0.22" />
          <path d="M 345 90 L 725 280 M 250 137 L 630 327 M 155 185 L 535 375" />
          <path d="M 535 90 L 155 280 M 630 137 L 250 327 M 725 185 L 345 375" />
        </g>

        {/* Restrained fiber-optic pathways */}
        <g strokeLinecap="round">
          {/* App -> Switch -> Firewall -> DB Switch -> DB */}
          <path d="M 130 220 L 275 162 L 440 232 L 605 168 L 742 225" stroke="url(#nx-fiber-mint)" strokeWidth="2.2" />
          <path d="M 130 220 L 275 162 L 440 232 L 605 168 L 742 225" stroke="#76E6D2" strokeOpacity="0.25" strokeWidth="6" />
          {/* Client -> Corp Switch -> Firewall */}
          <path d="M 145 342 L 295 282 L 440 232" stroke="url(#nx-fiber-violet)" strokeWidth="2" strokeDasharray="5 5" />
          {/* Secondary verification loop */}
          <path d="M 275 162 L 295 282" stroke="#9875F5" strokeOpacity="0.26" strokeWidth="1.2" strokeDasharray="3 4" />
          <path d="M 440 232 L 440 365" stroke="#9875F5" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 4" />
        </g>

        {/* Animated data pulses along fiber paths (disabled under prefers-reduced-motion) */}
        {!reduce &&
          packets.map((p, idx) => (
            <motion.circle
              key={idx}
              r="3.6"
              fill={p.color}
              filter="url(#nx-soft-glow)"
              initial={{ offsetDistance: "0%", opacity: 0 }}
              animate={{ offsetDistance: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
              transition={{
                duration: p.dur,
                delay: p.delay,
                repeat: Infinity,
                ease: "linear",
              }}
              style={{ offsetPath: `path('${p.d}')` }}
            />
          ))}

        {/* 1. APP COMPUTE TOWER (Top-Left: 130, 220) */}
        <g transform="translate(88, 128)">
          {/* Base shadow */}
          <polygon points="42,102 82,82 42,62 2,82" fill="#07050D" fillOpacity="0.7" />
          {/* Lower chassis */}
          <polygon points="42,96 78,78 78,44 42,62" fill="#171322" stroke="#9875F5" strokeOpacity="0.4" strokeWidth="1.1" />
          <polygon points="42,96 6,78 6,44 42,62" fill="#1E1830" stroke="#9875F5" strokeOpacity="0.4" strokeWidth="1.1" />
          <polygon points="42,62 78,44 42,26 6,44" fill="url(#nx-tower-top)" stroke="#9875F5" strokeOpacity="0.55" strokeWidth="1.1" />
          {/* Upper tier */}
          <polygon points="42,46 72,31 72,14 42,29" fill="#1A1528" stroke="#76E6D2" strokeOpacity="0.45" strokeWidth="1.1" />
          <polygon points="42,46 12,31 12,14 42,29" fill="#251E38" stroke="#76E6D2" strokeOpacity="0.45" strokeWidth="1.1" />
          <polygon points="42,29 72,14 42,-1 12,14" fill="#2D2546" stroke="#76E6D2" strokeOpacity="0.7" strokeWidth="1.1" />
          {/* Blade LEDs */}
          <circle cx="20" cy="56" r="1.8" fill="#76E6D2" />
          <circle cx="27" cy="60" r="1.8" fill="#9875F5" />
          <circle cx="20" cy="68" r="1.8" fill="#76E6D2" />
          <text x="42" y="122" textAnchor="middle" fill="#AAA4B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
            app-01 · 10.1.1.10
          </text>
        </g>

        {/* 2. CLIENT EDGE NODE (Bottom-Left: 145, 342) */}
        <g transform="translate(106, 286)">
          <polygon points="39,74 74,56 39,38 4,56" fill="#07050D" fillOpacity="0.75" />
          <polygon points="39,66 72,49 72,35 39,52" fill="#161221" stroke="#9875F5" strokeOpacity="0.38" strokeWidth="1.1" />
          <polygon points="39,66 6,49 6,35 39,52" fill="#211B33" stroke="#9875F5" strokeOpacity="0.38" strokeWidth="1.1" />
          <polygon points="39,52 72,35 39,18 6,35" fill="#2A2241" stroke="#9875F5" strokeOpacity="0.65" strokeWidth="1.1" />
          <circle cx="39" cy="35" r="4" fill="#9875F5" fillOpacity="0.25" stroke="#9875F5" strokeWidth="1.2" />
          <text x="39" y="92" textAnchor="middle" fill="#AAA4B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
            corp-pc · 10.1.2.50
          </text>
        </g>

        {/* 3. DISTRIBUTION SWITCHES (sw-app & sw-corp) */}
        {[
          { x: 242, y: 132, label: "sw-app", accent: "#76E6D2" },
          { x: 262, y: 252, label: "sw-corp", accent: "#9875F5" },
          { x: 572, y: 138, label: "sw-db", accent: "#76E6D2" },
        ].map((sw) => (
          <g key={sw.label} transform={`translate(${sw.x}, ${sw.y})`}>
            <polygon points="33,44 64,28 33,12 2,28" fill="#07050D" fillOpacity="0.7" />
            <polygon points="33,38 62,24 62,14 33,28" fill="#171322" stroke={sw.accent} strokeOpacity="0.45" strokeWidth="1" />
            <polygon points="33,38 4,24 4,14 33,28" fill="#221C35" stroke={sw.accent} strokeOpacity="0.45" strokeWidth="1" />
            <polygon points="33,28 62,14 33,0 4,14" fill="#2A233E" stroke={sw.accent} strokeOpacity="0.75" strokeWidth="1.1" />
            <circle cx="23" cy="14" r="1.6" fill={sw.accent} />
            <circle cx="33" cy="14" r="1.6" fill={sw.accent} />
            <circle cx="43" cy="14" r="1.6" fill="#AAA4B8" />
            <text x="33" y="58" textAnchor="middle" fill="#AAA4B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {sw.label}
            </text>
          </g>
        ))}

        {/* 4. CENTRAL VERIFICATION FIREWALL GATE (fw-core: 440, 232) */}
        <motion.g
          transform="translate(382, 126)"
          initial={reduce ? undefined : { y: 4, opacity: 0.9 }}
          animate={reduce ? undefined : { y: [0, -4, 0], opacity: 1 }}
          transition={reduce ? undefined : { duration: 6, repeat: Infinity, ease: EASE_EDITORIAL }}
        >
          {/* Base plinth */}
          <polygon points="58,144 114,116 58,88 2,116" fill="#090710" fillOpacity="0.85" stroke="#9875F5" strokeOpacity="0.25" />
          {/* Lower security pedestal */}
          <polygon points="58,132 104,109 104,88 58,111" fill="#161224" stroke="#9875F5" strokeOpacity="0.5" strokeWidth="1.1" />
          <polygon points="58,132 12,109 12,88 58,111" fill="#221C38" stroke="#9875F5" strokeOpacity="0.5" strokeWidth="1.1" />
          <polygon points="58,111 104,88 58,65 12,88" fill="#2B2344" stroke="#9875F5" strokeOpacity="0.7" strokeWidth="1.2" />

          {/* Floating translucent ACL inspection planes */}
          <polygon points="58,86 98,66 58,46 18,66" fill="url(#nx-gate-glass)" stroke="#9875F5" strokeWidth="1.2" />
          <polygon points="58,66 94,48 58,30 22,48" fill="url(#nx-gate-glass)" stroke="#76E6D2" strokeOpacity="0.8" strokeWidth="1.2" />
          <polygon points="58,46 88,31 58,16 28,31" fill="rgba(118,230,210,0.12)" stroke="#76E6D2" strokeWidth="1.35" />

          {/* Verified central diamond beacon */}
          <path d="M58 6L68 16L58 26L48 16L58 6Z" fill="#0B0912" stroke="#76E6D2" strokeWidth="1.5" filter="url(#nx-soft-glow)" />
          <circle cx="58" cy="16" r="2.6" fill="#76E6D2" />
          <text x="58" y="162" textAnchor="middle" fill="#F2EFF9" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
            fw-core · policy gate
          </text>
        </motion.g>

        {/* 5. DATABASE VAULT (db-01: 742, 225) */}
        <g transform="translate(692, 138)">
          <polygon points="50,118 94,96 50,74 6,96" fill="#07050D" fillOpacity="0.75" />
          {/* Vault body */}
          <polygon points="50,108 86,90 86,34 50,52" fill="#131922" stroke="#76E6D2" strokeOpacity="0.45" strokeWidth="1.1" />
          <polygon points="50,108 14,90 14,34 50,52" fill="#1A222E" stroke="#76E6D2" strokeOpacity="0.45" strokeWidth="1.1" />
          <polygon points="50,52 86,34 50,16 14,34" fill="#212E38" stroke="#76E6D2" strokeOpacity="0.85" strokeWidth="1.2" />
          {/* Vault disk rings */}
          <path d="M18 52 L50 68 L82 52" stroke="#76E6D2" strokeOpacity="0.4" strokeWidth="1" />
          <path d="M18 70 L50 86 L82 70" stroke="#76E6D2" strokeOpacity="0.4" strokeWidth="1" />
          <circle cx="50" cy="34" r="5" fill="#76E6D2" fillOpacity="0.22" stroke="#76E6D2" strokeWidth="1.2" />
          <text x="50" y="136" textAnchor="middle" fill="#AAA4B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
            db-01 · 10.1.3.10
          </text>
        </g>

        {/* Subtle restrained atmospheric particles */}
        {[
          [190, 92],
          [320, 74],
          [560, 82],
          [685, 110],
          [245, 368],
          [635, 342],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="1.4" fill={i % 2 === 0 ? "#9875F5" : "#76E6D2"} fillOpacity="0.42" />
        ))}
      </svg>

      <div className="hero-stage-footer">
        <span className="hero-telemetry-chip">
          <span className="dot-mint" aria-hidden="true" />
          SIMULATED INFRASTRUCTURE LANDSCAPE · DETERMINISTIC ACL &amp; REACHABILITY MODEL
        </span>
      </div>
    </div>
  );
}
