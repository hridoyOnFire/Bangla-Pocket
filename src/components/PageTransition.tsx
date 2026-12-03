import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

// Blur is the costliest part of the entrance; skip it on devices with few CPU cores.
const SOFT = (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 8) > 4
const BLUR_IN = SOFT ? 'blur(5px)' : 'blur(0px)'
const BLUR_OUT = SOFT ? 'blur(2px)' : 'blur(0px)'

/**
 * 4D page entrance: the incoming view tilts in from depth (perspective), springs up to scale,
 * slides sideways in the direction of travel and sharpens from a soft blur.
 */
function PageFrame({ children, dir }: { children: ReactNode; dir: number }) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)

  if (reduce) {
    return (
      <motion.div className="stagger" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
        {children}
      </motion.div>
    )
  }

  return (
    <motion.div
      ref={ref}
      className="stagger"
      style={{ transformPerspective: 1000, transformOrigin: '50% 0%', willChange: 'transform, opacity' }}
      initial={{ opacity: 0, scale: 0.92, rotateX: 10, rotateY: dir * 9, y: 28, x: dir * 18, filter: BLUR_IN }}
      animate={{
        opacity: 1,
        scale: 1,
        rotateX: 0,
        rotateY: 0,
        y: 0,
        x: 0,
        filter: 'blur(0px)',
        transition: {
          type: 'spring',
          stiffness: 240,
          damping: 22,
          mass: 0.9,
          opacity: { duration: 0.3 },
          filter: { duration: 0.42, ease: 'easeOut' },
        },
      }}
      exit={{
        opacity: 0,
        scale: 0.97,
        rotateX: -4,
        rotateY: dir * -6,
        y: -8,
        filter: BLUR_OUT,
        transition: { duration: 0.14, ease: 'easeIn' },
      }}
      onAnimationComplete={(definition) => {
        // Drop the finished transform and filter so the page stops using a GPU layer.
        if (typeof definition === 'object' && 'opacity' in definition && definition.opacity === 1 && ref.current) {
          ref.current.style.willChange = 'auto'
          ref.current.style.filter = 'none'
        }
      }}
    >
      {children}
    </motion.div>
  )
}

export function PageTransition({ pageKey, order, children }: { pageKey: string; order: readonly string[]; children: ReactNode }) {
  // Work out which way the user is travelling along the dock so the entrance leans that way.
  const [nav, setNav] = useState({ key: pageKey, dir: 0 })
  if (nav.key !== pageKey) {
    const dir = Math.sign(order.indexOf(pageKey) - order.indexOf(nav.key))
    setNav({ key: pageKey, dir })
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <PageFrame key={pageKey} dir={nav.dir}>
        {children}
      </PageFrame>
    </AnimatePresence>
  )
}
