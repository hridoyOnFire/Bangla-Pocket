import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Play } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { createPersistedStore } from '@/lib/store'
import { GxSegmented, Stage } from './gfx'
import { PLAYER_COLORS, darken, lighten } from './colors'

export { PLAYER_COLORS }

export type Dir = 'up' | 'down' | 'left' | 'right'
export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' }
export const ALL_DIRS: Dir[] = ['up', 'down', 'left', 'right']

/** Keyboard layouts for up to four local players. */
export const KEYMAPS: Record<string, Dir>[] = [
  { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' },
  { w: 'up', s: 'down', a: 'left', d: 'right' },
  { i: 'up', k: 'down', j: 'left', l: 'right' },
  { t: 'up', g: 'down', f: 'left', h: 'right' },
]

export interface Slot {
  name: string
  bot: boolean
}

export interface Setup {
  count: number
  slots: Slot[]
}

/** Names are remembered between games on this device. */
const namesStore = createPersistedStore<string[]>('bp.games.names.v1', ['', '', '', ''])

export function makeSetup(count: number): Setup {
  const names = namesStore.get()
  return { count, slots: [0, 1, 2, 3].map((i) => ({ name: names[i] ?? '', bot: false })) }
}

export function rememberNames(setup: Setup) {
  namesStore.set(setup.slots.map((slot) => slot.name.trim()))
}

export type Translate = ReturnType<typeof usePrefs>['t']

export function seatName(slot: Slot | undefined, index: number, t: Translate): string {
  return slot?.name.trim() || t('games.player_default', { n: String(index + 1) })
}

/** Calls tick at a fixed interval using one animation-frame loop. It idles while the tab is hidden. */
export function useTickLoop(tick: () => void, intervalMs: number, running: boolean) {
  const tickRef = useRef(tick)
  useEffect(() => {
    tickRef.current = tick
  })
  useEffect(() => {
    if (!running) return
    const clock = { raf: 0, last: performance.now(), acc: 0 }
    const frame = (now: number) => {
      clock.raf = requestAnimationFrame(frame)
      if (document.hidden) {
        clock.last = now
        return
      }
      clock.acc += Math.min(now - clock.last, 250)
      clock.last = now
      while (clock.acc >= intervalMs) {
        clock.acc -= intervalMs
        tickRef.current()
      }
    }
    clock.raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(clock.raf)
  }, [intervalMs, running])
}

/** Routes keyboard presses to the human players of a game. */
export function useKeyControls(active: boolean, humans: number[], onDir: (player: number, dir: Dir) => void) {
  const handler = useRef(onDir)
  useEffect(() => {
    handler.current = onDir
  })
  const key = humans.join(',')
  useEffect(() => {
    if (!active) return
    const list = key ? key.split(',').map(Number) : []
    const onKey = (event: KeyboardEvent) => {
      const name = event.key.length === 1 ? event.key.toLowerCase() : event.key
      for (const player of list) {
        const dir = KEYMAPS[player]?.[name]
        if (dir) {
          event.preventDefault()
          handler.current(player, dir)
          return
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, key])
}

const PAD_ICONS = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight }

/** A small on-screen direction pad for phones. */
export function DPad({ color, label, onDir }: { color: string; label: string; onDir: (dir: Dir) => void }) {
  const cell = (dir: Dir, className: string) => {
    const Icon = PAD_ICONS[dir]
    return (
      <button
        type="button"
        aria-label={`${label} ${dir}`}
        onPointerDown={(event) => {
          event.preventDefault()
          onDir(dir)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') onDir(dir)
        }}
        className={clsx('focus-ring grid size-11 place-items-center rounded-xl text-slate-900', className)}
        style={{ background: color, touchAction: 'none' }}
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    )
  }
  return (
    <div className="grid grid-cols-3 gap-1" role="group" aria-label={label}>
      <span />
      {cell('up', '')}
      <span />
      {cell('left', '')}
      {cell('down', '')}
      {cell('right', '')}
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={clsx(
        'focus-ring relative h-7 w-12 shrink-0 rounded-full border transition',
        on ? 'border-transparent bg-gradient-to-r from-lime to-sky shadow-[0_0_14px_-2px_rgb(var(--lime))]' : 'border-white/15 bg-white/10',
      )}
    >
      <span className={clsx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-0.5')} />
    </button>
  )
}

/** A labelled row of choices for custom options. Values are numbers shown with their own labels. */
export function OptionRow({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  options: { value: number; label: string }[]
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-slate-300">{label}</p>
      <GxSegmented
        label={label}
        value={String(value)}
        onChange={(next) => onChange(Number(next))}
        options={options.map((option) => ({ value: String(option.value), label: option.label }))}
      />
    </div>
  )
}

/** Shared match setup: player count, a name and an Auto-Play switch for every seat, plus custom options. */
export function GameSetup({
  title,
  setup,
  onChange,
  onStart,
  minPlayers = 1,
  maxPlayers = 4,
  note,
  children,
}: {
  title: string
  setup: Setup
  onChange: (next: Setup) => void
  onStart: () => void
  minPlayers?: number
  maxPlayers?: number
  note?: string
  children?: ReactNode
}) {
  const { t } = usePrefs()
  const counts = [1, 2, 3, 4].filter((n) => n >= minPlayers && n <= maxPlayers)
  const patchSlot = (index: number, patch: Partial<Slot>) =>
    onChange({ ...setup, slots: setup.slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)) })
  const seats = setup.slots.slice(0, setup.count)
  const allBots = seats.every((slot) => slot.bot)

  return (
    <Stage className="space-y-4 !p-4">
      <div>
        <p className="eyebrow !text-slate-400">{t('games.setup')}</p>
        <h3 className="display text-2xl font-extrabold text-white">{title}</h3>
      </div>

      <div className="space-y-3">
        <p className="text-xs font-semibold text-slate-300">{t('games.players')}</p>
        <GxSegmented
          label={t('games.players')}
          value={String(setup.count)}
          onChange={(next) => onChange({ ...setup, count: Number(next) })}
          options={counts.map((n) => ({ value: String(n), label: t('games.p_n', { n: String(n) }) }))}
        />
        {note && <p className="text-xs text-slate-400 text-pretty">{note}</p>}

        <ul className="space-y-2">
          {seats.map((slot, i) => {
            const color = PLAYER_COLORS[i] ?? '#fff'
            return (
              <li key={i} className="gx-badge !flex-none gap-2.5" style={{ '--c': color } as CSSProperties}>
                <span className="gx-orb" style={{ background: `radial-gradient(circle at 35% 30%, ${lighten(color, 0.7)}, ${color} 45%, ${darken(color, 0.5)})` }} />
                <input
                  value={slot.name}
                  maxLength={12}
                  onChange={(event) => patchSlot(i, { name: event.target.value })}
                  placeholder={t('games.player_default', { n: String(i + 1) })}
                  aria-label={`${t('games.name')} ${i + 1}`}
                  className="focus-ring min-h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white placeholder:text-slate-500"
                />
                <span className="flex items-center gap-1.5">
                  <Bot className={clsx('size-4', slot.bot ? 'text-white' : 'text-slate-500')} aria-hidden="true" />
                  <Toggle on={slot.bot} onChange={(bot) => patchSlot(i, { bot })} label={`${t('games.bot')} ${i + 1}`} />
                </span>
              </li>
            )
          })}
        </ul>
        <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Bot className="size-3.5" aria-hidden="true" /> {t('games.bot')}
        </p>
        <button
          type="button"
          onClick={() => onChange({ ...setup, slots: setup.slots.map((slot, i) => (i < setup.count ? { ...slot, bot: !allBots } : slot)) })}
          className="gx-btn w-full"
        >
          {allBots ? t('games.all_manual') : t('games.all_bots')}
        </button>
      </div>

      {children && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-3">
          <p className="eyebrow !text-slate-400">{t('games.custom')}</p>
          {children}
        </div>
      )}

      <button type="button" onClick={onStart} className="gx-roll">
        <Play className="size-5" aria-hidden="true" /> {t('games.start')}
      </button>
    </Stage>
  )
}

/**
 * One animation-frame loop for canvas games. Game logic steps at a fixed interval and draw() runs every
 * frame with alpha (0 to 1) between the last two steps, so motion stays smooth. It idles while the tab is hidden.
 */
export function useAnimLoop({ running, intervalMs, step, draw }: { running: boolean; intervalMs: number; step: () => void; draw: (alpha: number, now: number) => void }) {
  const stepRef = useRef(step)
  const drawRef = useRef(draw)
  useEffect(() => {
    stepRef.current = step
    drawRef.current = draw
  })
  useEffect(() => {
    if (!running) return
    const clock = { raf: 0, last: performance.now(), acc: 0 }
    const frame = (now: number) => {
      clock.raf = requestAnimationFrame(frame)
      if (document.hidden) {
        clock.last = now
        return
      }
      clock.acc += Math.min(now - clock.last, 250)
      clock.last = now
      while (clock.acc >= intervalMs) {
        clock.acc -= intervalMs
        stepRef.current()
      }
      drawRef.current(clock.acc / intervalMs, now)
    }
    clock.raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(clock.raf)
  }, [intervalMs, running])
}
