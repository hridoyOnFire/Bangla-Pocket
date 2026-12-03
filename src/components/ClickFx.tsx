import { useEffect } from 'react'
import { playClick } from '@/lib/sfx'
import { INTERACTIVE_SELECTOR } from './Fx3D'

const BURST_TARGETS = `${INTERACTIVE_SELECTOR}, [role='button'], .card, .card-inner, .glass-panel, input[type='checkbox'], input[type='file'], label`
const MIN_SPARKS = 6
const MAX_SPARKS = 8
const MAX_LIVE_NODES = 30
const MIN_GAP_MS = 70
const STAR = 'polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%)'
const GLITTER = ['#FFD54A', '#FFFFFF', '#7CFFCB', '#FF7AC6', '#8FD3FF', '#FFB86B', '#FFD54A', '#FFFFFF']

function channel(name: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return raw || '255 255 255'
}

function spawn(layer: HTMLElement, css: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const el = document.createElement('div')
  Object.assign(el.style, { position: 'absolute', pointerEvents: 'none', borderRadius: '9999px' }, css)
  layer.appendChild(el)
  return el
}

function run(el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const animation = el.animate(keyframes, { fill: 'forwards', ...options })
  animation.onfinish = () => el.remove()
  animation.oncancel = () => el.remove()
}

/** A light "চমকিলা" burst: one ring and 6 to 8 glitter stars and dots. Only transform and opacity are animated. */
function burst(layer: HTMLElement, x: number, y: number) {
  const lime = channel('--lime')
  const at = (size: number) => ({ left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` })

  run(spawn(layer, { ...at(16), border: `2px solid rgb(${lime} / 0.8)` }), [
    { transform: 'scale(0.2)', opacity: 1 },
    { transform: 'scale(3.8)', opacity: 0 },
  ], { duration: 460, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })

  const count = MIN_SPARKS + Math.floor(Math.random() * (MAX_SPARKS - MIN_SPARKS + 1))
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6
    const distance = 28 + Math.random() * 34
    const size = 6 + Math.random() * 4
    const color = GLITTER[i % GLITTER.length] ?? '#FFFFFF'
    const isStar = i % 3 !== 0
    const spark = spawn(layer, {
      ...at(size * (isStar ? 1.5 : 1)),
      background: color,
      borderRadius: isStar ? '0' : '9999px',
      clipPath: isStar ? STAR : 'none',
    })
    run(spark, [
      { transform: 'translate(0, 0) scale(0.5)', opacity: 1 },
      { transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance + 10}px) scale(0)`, opacity: 0 },
    ], { duration: 420 + Math.random() * 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
  }
}

/** Global tactile feedback: an energy ring, glitter burst and chime wherever a control, card, swatch or nav item is pressed. */
export function ClickFx() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let lastBurst = 0
    const layer = document.createElement('div')
    layer.setAttribute('aria-hidden', 'true')
    Object.assign(layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '9990', overflow: 'hidden' })
    document.body.appendChild(layer)

    const onDown = (event: PointerEvent) => {
      if (reduce.matches || !event.isPrimary || document.hidden) return
      const target = (event.target as Element | null)?.closest(BURST_TARGETS)
      if (!target || target.matches(':disabled, [aria-disabled="true"]')) return
      const now = performance.now()
      if (now - lastBurst < MIN_GAP_MS || layer.childElementCount > MAX_LIVE_NODES) return
      lastBurst = now
      burst(layer, event.clientX, event.clientY)
    }

    const onClick = (event: MouseEvent) => {
      const control = (event.target as Element | null)?.closest(INTERACTIVE_SELECTOR)
      if (!control || control.matches(':disabled, [aria-disabled="true"]')) return
      playClick()
      if (event.detail === 0 && !reduce.matches && !document.hidden && layer.childElementCount <= MAX_LIVE_NODES) {
        const rect = control.getBoundingClientRect()
        burst(layer, rect.left + rect.width / 2, rect.top + rect.height / 2)
      }
    }

    document.addEventListener('pointerdown', onDown, { capture: true, passive: true })
    document.addEventListener('click', onClick, { capture: true })
    return () => {
      document.removeEventListener('pointerdown', onDown, { capture: true })
      document.removeEventListener('click', onClick, { capture: true })
      layer.remove()
    }
  }, [])

  return null
}
