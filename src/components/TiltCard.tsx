import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion'
import clsx from 'clsx'

/**
 * A card that tilts toward the pointer or finger in 3D, with a holographic sheen that follows it.
 * The pointer position is also exposed as --px / --py (-1 to 1) so decorations can shift for depth.
 */
export function TiltCard({ className, children, max = 11 }: { className?: string; children: ReactNode; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const rotateX = useSpring(rx, { stiffness: 170, damping: 15, mass: 0.6 })
  const rotateY = useSpring(ry, { stiffness: 170, damping: 15, mass: 0.6 })

  const frame = useRef(0)
  const latest = useRef({ x: 0, y: 0 })

  const apply = () => {
    frame.current = 0
    const el = ref.current
    if (!el || document.hidden) return
    const box = el.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    const px = Math.min(1, Math.max(0, (latest.current.x - box.left) / box.width))
    const py = Math.min(1, Math.max(0, (latest.current.y - box.top) / box.height))
    ry.set((px - 0.5) * 2 * max)
    rx.set(-(py - 0.5) * 2 * max)
    el.style.setProperty('--mx', `${px * 100}%`)
    el.style.setProperty('--my', `${py * 100}%`)
    el.style.setProperty('--px', String((px - 0.5) * 2))
    el.style.setProperty('--py', String((py - 0.5) * 2))
    el.style.setProperty('--sheen', '1')
  }

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (reduce) return
    latest.current = { x: event.clientX, y: event.clientY }
    if (!frame.current) frame.current = requestAnimationFrame(apply)
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const leave = () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const el = ref.current
    rx.set(0)
    ry.set(0)
    if (!el) return
    el.style.setProperty('--px', '0')
    el.style.setProperty('--py', '0')
    el.style.setProperty('--sheen', '0')
  }

  return (
    <motion.div
      ref={ref}
      onPointerMove={move}
      onPointerDown={move}
      onPointerLeave={leave}
      onPointerCancel={leave}
      onPointerUp={(event) => {
        if (event.pointerType !== 'mouse') leave()
      }}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      style={{ rotateX, rotateY, transformPerspective: 900, touchAction: 'pan-y' }}
      className={clsx('tilt-card', className)}
    >
      {children}
      <span className="card-sheen" aria-hidden="true" />
    </motion.div>
  )
}
