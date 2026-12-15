import { motion, useReducedMotion, type Transition } from "motion/react";
import type { ReactNode } from "react";

/** Editorial easing curves matching NETPULSE NEXUS motion language. */
export const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const MOTION_TIMING = {
  micro: { duration: 0.15, ease: EASE_EDITORIAL } satisfies Transition,
  panel: { duration: 0.28, ease: EASE_EDITORIAL } satisfies Transition,
  page: { duration: 0.34, ease: EASE_EDITORIAL } satisfies Transition,
  chapter: { duration: 0.65, ease: EASE_EDITORIAL } satisfies Transition,
  springSnappy: { type: "spring", stiffness: 380, damping: 32, mass: 0.85 } satisfies Transition,
};

/** Coordinated page/workspace entrance that collapses cleanly when reduced motion is preferred. */
export function PageTransition({ children, routeKey }: { children: ReactNode; routeKey: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={routeKey}
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.994 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 1 } : { opacity: 0, y: -4, scale: 0.996 }}
      transition={reduce ? { duration: 0 } : MOTION_TIMING.page}
      className="page-transition-wrap"
    >
      {children}
    </motion.div>
  );
}

/** Staggered entrance wrapper for structured operational panels. */
export function PanelReveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.3, delay, ease: EASE_EDITORIAL }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Slide-out right inspection drawer with subtle backdrop fade. */
export function SlideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <motion.aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        initial={reduce ? { opacity: 1 } : { opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, x: 20 }}
        transition={reduce ? { duration: 0 } : MOTION_TIMING.panel}
      >
        <div className="drawer-head">
          <div>
            <div className="drawer-title">{title}</div>
            {subtitle && <div className="drawer-sub">{subtitle}</div>}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close inspector">
            Esc
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </motion.aside>
    </div>
  );
}
