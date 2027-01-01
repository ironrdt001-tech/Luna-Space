import { useReducedMotion, type Variants } from 'motion/react'

export const DROPDOWN_EASE = [0.16, 1, 0.3, 1] as const
export const DROPDOWN_OPEN_DURATION = 0.2
export const DROPDOWN_CLOSE_DURATION = 0.15

export const wrapperVariants: Variants = {
  open: {
    scaleY: 1,
    opacity: 1,
    transition: {
      when: 'beforeChildren',
      staggerChildren: 0.08,
      duration: DROPDOWN_OPEN_DURATION,
      ease: DROPDOWN_EASE,
    },
  },
  closed: {
    scaleY: 0,
    opacity: 0,
    transition: {
      when: 'afterChildren',
      staggerChildren: 0.05,
      staggerDirection: -1,
      duration: DROPDOWN_CLOSE_DURATION,
      ease: DROPDOWN_EASE,
    },
  },
}

export const reducedWrapperVariants: Variants = {
  open: { opacity: 1, transition: { duration: 0 } },
  closed: { opacity: 0, transition: { duration: 0 } },
}

export const iconVariants: Variants = {
  open: { rotate: 180 },
  closed: { rotate: 0 },
}

export const itemVariants: Variants = {
  open: {
    opacity: 1,
    y: 0,
    transition: {
      when: 'beforeChildren',
      duration: 0.15,
    },
  },
  closed: {
    opacity: 0,
    y: -12,
    transition: {
      when: 'afterChildren',
      duration: 0.1,
    },
  },
}

export const reducedItemVariants: Variants = {
  open: { opacity: 1, y: 0, transition: { duration: 0 } },
  closed: { opacity: 0, y: 0, transition: { duration: 0 } },
}

export const actionIconVariants: Variants = {
  open: { scale: 1, y: 0 },
  closed: { scale: 0, y: -6 },
}

/**
 * Shared dropdown motion hook (single source of truth matching AccountMenuDropdown).
 * Keeps the surface mounted so open/close/rapid-toggle animations always play smoothly,
 * sets pointer-events: none immediately on close, and honors prefers-reduced-motion.
 */
export function useMenuMotion(
  open: boolean,
  options: { originY?: 0 | 1 } = {},
) {
  const reducedMotion = useReducedMotion()
  const originY = options.originY ?? 0
  return {
    reducedMotion: Boolean(reducedMotion),
    wrapperVariants: reducedMotion ? reducedWrapperVariants : wrapperVariants,
    itemVariants: reducedMotion ? reducedItemVariants : itemVariants,
    initial: 'closed' as const,
    animate: (open ? 'open' : 'closed') as 'open' | 'closed',
    style: {
      originY,
      pointerEvents: (open ? 'auto' : 'none') as 'auto' | 'none',
    },
    'aria-hidden': !open,
  }
}
