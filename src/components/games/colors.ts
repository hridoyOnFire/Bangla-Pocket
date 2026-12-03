/** Player colours: crimson magenta, emerald green, royal blue and warm gold. */
export const PLAYER_COLORS = ['#E8337F', '#10B981', '#3B82F6', '#F59E0B'] as const

function parse(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(hex: string, target: number, amount: number): string {
  const [r, g, b] = parse(hex)
  const f = (v: number) => Math.round(v + (target - v) * amount)
  return `rgb(${f(r)} ${f(g)} ${f(b)})`
}

export const lighten = (hex: string, amount: number) => mix(hex, 255, amount)
export const darken = (hex: string, amount: number) => mix(hex, 0, amount)

export type Rgb = [number, number, number]

/** Reads one theme colour channel triplet (for example `--lime`) from the page, so canvas boards can follow the app theme. */
export function themeRgb(name: '--lime' | '--sky' | '--sun' | '--orchid'): Rgb {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number)
  return [raw[0] || 255, raw[1] || 255, raw[2] || 255]
}

/** Changes whenever the colour theme or Day/Night mode changes; used to rebuild cached board images. */
export function themeKey(): string {
  const root = document.documentElement
  return `${root.dataset.color ?? 'pink'}|${root.dataset.theme ?? 'dark'}`
}

export const rgba = (c: Rgb, alpha: number) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`

/** Blends a theme colour into a dark base colour. */
export function tint(base: Rgb, c: Rgb, amount: number): string {
  const f = (a: number, b: number) => Math.round(a + (b - a) * amount)
  return `rgb(${f(base[0], c[0])},${f(base[1], c[1])},${f(base[2], c[2])})`
}
