import { ArrowRight, Compass, Layers, ShieldCheck, Sparkles, Sun, Moon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { HeroIsometricScene } from "../components/HeroIsometricScene";
import { EASE_EDITORIAL } from "../components/MotionPrimitives";
import { NarrativeChapters } from "../components/NarrativeChapters";
import { NexusMark } from "../components/NexusMark";

interface LandingProps {
  onEnterWorkspace: (screen: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

export function LandingScreen({ onEnterWorkspace, theme, onToggleTheme }: LandingProps) {
  const reduce = useReducedMotion();

  const scrollToStory = () => {
    document.getElementById("narrative")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="landing-root">
      {/* Refined top navigation bar */}
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="brand-lockup">
            <motion.div layoutId="nexus-brand-mark">
              <NexusMark size={30} />
            </motion.div>
            <div>
              <div className="brand-name">NETPULSE NEXUS</div>
              <div className="brand-sub mono">THE INVISIBLE NETWORK</div>
            </div>
          </div>

          <nav className="landing-links" aria-label="Primary landing navigation">
            <button className="nav-text-btn" onClick={scrollToStory}>
              Architecture Story
            </button>
            <button className="nav-text-btn" onClick={() => onEnterWorkspace("twin")}>
              Network Twin
            </button>
            <button className="nav-text-btn" onClick={() => onEnterWorkspace("investigation")}>
              AI Investigation
            </button>
            <button className="nav-text-btn" onClick={() => onEnterWorkspace("eval")}>
              Evaluation Lab
            </button>
          </nav>

          <div className="landing-actions">
            <button
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "Daylight" : "Obsidian"} theme`}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => onEnterWorkspace("inbox")}>
              Enter the Nexus <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Full-viewport hero */}
      <main className="hero-section">
        <div className="hero-grid-bg" aria-hidden="true" />
        <div className="hero-inner">
          <motion.div
            className="hero-copy"
            initial={reduce ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.55, ease: EASE_EDITORIAL }}
          >
            <div className="hero-pill">
              <ShieldCheck size={13} className="mint-icon" aria-hidden="true" />
              <span className="mono">SIMULATION-BASED · DETERMINISTIC POLICY VERIFICATION</span>
            </div>

            <h1 className="hero-headline">
              Intelligence for an <span className="hero-accent">interconnected</span> world.
            </h1>

            <p className="hero-tagline">See the unseen. Verify the unknown.</p>

            <p className="hero-description">
              NETPULSE NEXUS models enterprise switches, firewalls, and application tiers inside a deterministic network digital twin—pairing grounded hybrid retrieval and LangGraph reasoning with hash-bound human approval before any simulated change applies.
            </p>

            <div className="hero-cta-row">
              <button className="btn btn-primary btn-lg" onClick={() => onEnterWorkspace("inbox")}>
                Enter the Nexus <ArrowRight size={16} />
              </button>
              <button className="btn btn-secondary btn-lg" onClick={() => onEnterWorkspace("twin")}>
                <Compass size={16} /> Explore Architecture
              </button>
            </div>

            <div className="hero-pillars">
              <div className="pillar-item">
                <Layers size={14} className="violet-icon" aria-hidden="true" />
                <span>Simulate · Reason · Verify · Protect</span>
              </div>
              <div className="pillar-item">
                <Sparkles size={14} className="mint-icon" aria-hidden="true" />
                <span>Synthetic scenarios · Recommendation-only console</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="hero-visual-col"
            initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.65, delay: 0.08, ease: EASE_EDITORIAL }}
          >
            <HeroIsometricScene />
          </motion.div>
        </div>

        <button className="scroll-cue mono" onClick={scrollToStory} aria-label="Scroll to five-chapter product narrative">
          <span>SCROLL TO EXPLORE THE 5-CHAPTER STORY</span>
          <span aria-hidden="true">↓</span>
        </button>
      </main>

      {/* Scroll-driven 5-chapter product storytelling */}
      <NarrativeChapters onEnterWorkspace={onEnterWorkspace} />

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="row">
            <NexusMark size={20} />
            <span className="mono small muted">NETPULSE NEXUS · SIMULATION-ONLY NETWORK OPERATIONS</span>
          </div>
          <span className="mono small muted">Built-in cases are synthetic. Never auto-applies to production devices.</span>
        </div>
      </footer>
    </div>
  );
}
