import type { Transition, Variants } from "framer-motion";

/** Shared timings for presentation-only motion. Financial state must never depend on animations. */
export const motionTiming = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
  easeOut: [0.22, 1, 0.36, 1] as const,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0 },
};

export const fadeUpTransition: Transition = {
  duration: motionTiming.base,
  ease: motionTiming.easeOut,
};

export const revealViewport = { once: true, amount: 0.12 } as const;