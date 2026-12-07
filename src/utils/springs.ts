import type { Transition, TargetAndTransition } from 'framer-motion';

/**
 * Tactile Spring Physics Presets (Apple-grade compositor-only motion)
 * Every transition animates strictly transform/opacity and respects
 * <MotionConfig reducedMotion="user">.
 */

/** Crisp, snappy detent for primary buttons, chips, and icon actions */
export const SPRING_TAP: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 28,
  mass: 0.7,
};

/** Weighted, grounded press for full-width clinical list items & rows */
export const SPRING_ROW: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 32,
  mass: 0.8,
};

/** Tactile lift & compress for Bento cards & interactive tiles */
export const SPRING_CARD: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 26,
  mass: 0.85,
};

/** Shared-element layoutId spring glide for segmented thumbs & active nav pills */
export const SPRING_GLIDE: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 30,
  mass: 0.85,
};

/** Playful elastic pop for star bookmarks, floating islands, and toasts */
export const SPRING_POP: Transition = {
  type: 'spring',
  stiffness: 500,
  damping: 22,
  mass: 0.75,
};

/** Smooth physical reveal for popovers, expandable trays, and inline cards */
export const SPRING_SHEET: Transition = {
  type: 'spring',
  stiffness: 390,
  damping: 30,
  mass: 0.85,
};

/** Standard gesture targets */
export const TAP_BUTTON: TargetAndTransition = { scale: 0.96 };
export const TAP_CHIP: TargetAndTransition = { scale: 0.94 };
export const TAP_ICON: TargetAndTransition = { scale: 0.88 };
export const TAP_STAR: TargetAndTransition = { scale: 0.8 };
export const TAP_ROW: TargetAndTransition = { scale: 0.986 };
export const TAP_CARD: TargetAndTransition = { scale: 0.965, y: 0 };
