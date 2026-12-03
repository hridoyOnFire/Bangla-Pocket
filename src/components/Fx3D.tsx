import { useEffect } from 'react'
import { playHover, unlockAudio } from '@/lib/sfx'

/** Everything tappable that gets the shared 3D lift: buttons, links, tabs, switches, summaries and file pickers. */
export const INTERACTIVE_SELECTOR =
  "button, a[href], [role='tab'], [role='radio'], [role='switch'], summary, label:has(input[type='file'])"
const SKIP = '.no-press, .bp-no-3d, :disabled, [aria-disabled="true"]'

function itemOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const item = target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
  return item && !item.matches(SKIP) ? item : null
}

function tilt(el: HTMLElement, clientX: number, clientY: number, pressed: boolean) {
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return
  const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
  const max = Math.min(12, 2600 / Math.max(rect.width, rect.height))
  const rx = (0.5 - py) * 2 * max
  const ry = (px - 0.5) * 2 * max
  el.classList.add('bp-3d-item', 'bp-tilting')
  el.style.setProperty('--tx', String((px - 0.5) * 2))
  el.style.setProperty('--ty', String((py - 0.5) * 2))
  el.style.transform = pressed
    ? `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(2px) scale(0.96)`
    : `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(8px) scale(1.03)`
}

function release(el: HTMLElement) {
  el.classList.remove('bp-tilting')
  el.style.transform = ''
  el.style.removeProperty('--tx')
  el.style.removeProperty('--ty')
}

/**
 * Gives every interactive element the same 3D tilt and lift (the `bp-3d-item` class) on mouse move or touch,
 * with a rim highlight, and plays the soft hover pop. Handlers are delegated, so new views are covered
 * automatically, and the work is limited to one update per animation frame.
 */
export function Fx3D() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let active: HTMLElement | null = null
    let pressed = false
    let releaseTimer: number | undefined
    let frame = 0
    let pending: { x: number; y: number; item: HTMLElement } | undefined

    const drop = () => {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      pending = undefined
      if (active) release(active)
      active = null
    }

    const flush = () => {
      frame = 0
      if (!pending || document.hidden) return
      const { x, y, item } = pending
      pending = undefined
      active = item
      tilt(item, x, y, pressed)
    }

    const schedule = (item: HTMLElement, x: number, y: number) => {
      pending = { x, y, item }
      if (!frame) frame = requestAnimationFrame(flush)
    }

    const onMove = (event: PointerEvent) => {
      if (reduce.matches || document.hidden) return
      if (event.pointerType !== 'mouse' && !pressed) return
      const item = itemOf(event.target)
      if (active && active !== item) drop()
      if (item) schedule(item, event.clientX, event.clientY)
    }

    const onDown = (event: PointerEvent) => {
      unlockAudio()
      window.clearTimeout(releaseTimer)
      const item = itemOf(event.target)
      if (!item) return
      pressed = true
      if (event.pointerType !== 'mouse') playHover()
      if (reduce.matches) return
      if (active && active !== item) drop()
      schedule(item, event.clientX, event.clientY)
    }

    const onUp = (event: PointerEvent) => {
      pressed = false
      if (!active) return
      if (event.pointerType === 'mouse') {
        schedule(active, event.clientX, event.clientY)
      } else {
        const done = active
        releaseTimer = window.setTimeout(() => {
          release(done)
          if (active === done) active = null
        }, 180)
      }
    }

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const item = itemOf(event.target)
      if (!item) return
      const from = event.relatedTarget
      if (from instanceof Node && item.contains(from)) return
      playHover()
    }

    const onOut = (event: PointerEvent) => {
      if (!active) return
      const to = event.relatedTarget
      if (to instanceof Node && active.contains(to)) return
      if (event.pointerType === 'mouse') drop()
    }

    const onKey = () => unlockAudio()

    document.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerdown', onDown, { passive: true })
    document.addEventListener('pointerup', onUp, { passive: true })
    document.addEventListener('pointercancel', onUp, { passive: true })
    document.addEventListener('pointerover', onOver, { passive: true })
    document.addEventListener('pointerout', onOut, { passive: true })
    document.addEventListener('keydown', onKey, { passive: true })
    return () => {
      window.clearTimeout(releaseTimer)
      drop()
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onUp)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  return null
}
