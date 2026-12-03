import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePrefs } from '@/i18n/prefs'
import { playBad, playScore, playWin } from '@/lib/sfx'
import { ControlBar, PlayerBadge, ProgressBar, ResultOverlay, Stage } from './gfx'
import { darken, lighten, rgba, themeKey, themeRgb, tint } from './colors'
import {
  DIR_VEC,
  DPad,
  GameSetup,
  OptionRow,
  PLAYER_COLORS,
  makeSetup,
  rememberNames,
  seatName,
  useAnimLoop,
  useKeyControls,
  type Dir,
  type Setup,
} from './shared'

const SIZE = 14
const CELL = 32
const PIXELS = SIZE * CELL
const SPEEDS = [190, 135, 95, 68]
const DURATIONS = [30, 60, 90]
const GOLD = 4
const MAX_COINS = 9
const MAX_FX = 36

interface Coin {
  x: number
  y: number
  kind: number
  born: number
}

interface Runner {
  x: number
  y: number
  px: number
  py: number
  dir: Dir
  score: number
  bot: boolean
}

interface Fx {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
  text?: string
}

const STARTS: { x: number; y: number; dir: Dir }[] = [
  { x: 1, y: 1, dir: 'right' },
  { x: 12, y: 12, dir: 'left' },
  { x: 12, y: 1, dir: 'down' },
  { x: 1, y: 12, dir: 'up' },
]

const wrap = (v: number) => (v + SIZE) % SIZE

/** Shortest signed distance on a wrapping axis. */
function delta(from: number, to: number): number {
  const d = wrap(to - from)
  return d > SIZE / 2 ? d - SIZE : d
}

const coinValue = (kind: number, player: number) => (kind === GOLD ? 1 : kind === player ? 3 : -1)

function spawn(runners: Runner[], coins: Coin[], now: number) {
  const taken = new Set(coins.map((c) => c.y * SIZE + c.x))
  for (let tries = 0; tries < 30; tries += 1) {
    const x = Math.floor(Math.random() * SIZE)
    const y = Math.floor(Math.random() * SIZE)
    if (taken.has(y * SIZE + x) || runners.some((r) => r.x === x && r.y === y)) continue
    const kind = Math.random() < 0.28 ? GOLD : Math.floor(Math.random() * runners.length)
    coins.push({ x, y, kind, born: now })
    return
  }
}

function botDir(runner: Runner, player: number, coins: Coin[]): Dir {
  let best: Coin | undefined
  let bestScore = -Infinity
  for (const coin of coins) {
    const value = coinValue(coin.kind, player)
    if (value <= 0) continue
    const dist = Math.abs(delta(runner.x, coin.x)) + Math.abs(delta(runner.y, coin.y))
    const score = value / (dist + 1)
    if (score > bestScore) {
      bestScore = score
      best = coin
    }
  }
  if (!best) return runner.dir
  const dx = delta(runner.x, best.x)
  const dy = delta(runner.y, best.y)
  if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) return dx > 0 ? 'right' : 'left'
  if (dy !== 0) return dy > 0 ? 'down' : 'up'
  return runner.dir
}

/** Moves every runner one tile and resolves coin pickups. Mutates what it is given. */
function advance(runners: Runner[], coins: Coin[], now: number) {
  const hits: { x: number; y: number; value: number; player: number; human: boolean }[] = []
  runners.forEach((runner, player) => {
    runner.px = runner.x
    runner.py = runner.y
    if (runner.bot) runner.dir = botDir(runner, player, coins)
    const v = DIR_VEC[runner.dir]
    runner.x = wrap(runner.x + v.x)
    runner.y = wrap(runner.y + v.y)
    const index = coins.findIndex((c) => c.x === runner.x && c.y === runner.y)
    if (index < 0) return
    const value = coinValue(coins[index].kind, player)
    coins.splice(index, 1)
    runner.score = Math.max(0, runner.score + value)
    hits.push({ x: runner.x, y: runner.y, value, player, human: !runner.bot })
  })
  while (coins.length < 6) spawn(runners, coins, now)
  if (coins.length < MAX_COINS && Math.random() < 0.25) spawn(runners, coins, now)
  return hits
}

/* ---------- drawing ---------- */

let background: HTMLCanvasElement | undefined
let backgroundKey = ''

function boardImage(dpr: number): HTMLCanvasElement {
  const key = `${themeKey()}|${dpr}`
  if (background && backgroundKey === key) return background
  const canvas = document.createElement('canvas')
  canvas.width = PIXELS * dpr
  canvas.height = PIXELS * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.scale(dpr, dpr)
  const base = ctx.createRadialGradient(PIXELS / 2, PIXELS / 2, 20, PIXELS / 2, PIXELS / 2, PIXELS * 0.75)
  const lime = themeRgb('--lime')
  const sky = themeRgb('--sky')
  base.addColorStop(0, tint([22, 32, 77], lime, 0.2))
  base.addColorStop(1, tint([7, 10, 26], sky, 0.07))
  ctx.fillStyle = base
  ctx.fillRect(0, 0, PIXELS, PIXELS)
  ctx.strokeStyle = rgba(sky, 0.16)
  ctx.lineWidth = 1
  for (let i = 1; i < SIZE; i += 1) {
    ctx.beginPath()
    ctx.moveTo(i * CELL, 0)
    ctx.lineTo(i * CELL, PIXELS)
    ctx.moveTo(0, i * CELL)
    ctx.lineTo(PIXELS, i * CELL)
    ctx.stroke()
  }
  ctx.strokeStyle = rgba(lime, 0.55)
  ctx.lineWidth = 3
  ctx.strokeRect(1.5, 1.5, PIXELS - 3, PIXELS - 3)
  background = canvas
  backgroundKey = key
  return canvas
}

const at = (v: number) => v * CELL + CELL / 2

function drawCoin(ctx: CanvasRenderingContext2D, coin: Coin, now: number) {
  const cx = at(coin.x)
  const cy = at(coin.y)
  const age = Math.min(1, (now - coin.born) / 260)
  const pop = 1 + Math.sin(age * Math.PI) * 0.35 * (1 - age)
  const spin = Math.abs(Math.cos(now / 260 + coin.x * 0.9 + coin.y * 0.5))
  const rx = CELL * 0.34 * pop * (0.22 + 0.78 * spin)
  const ry = CELL * 0.34 * pop
  const gold = coin.kind === GOLD
  const rim = gold ? '#fbbf24' : (PLAYER_COLORS[coin.kind] ?? '#fff')

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL * 0.8)
  glow.addColorStop(0, `${rim}66`)
  glow.addColorStop(1, `${rim}00`)
  ctx.fillStyle = glow
  ctx.fillRect(cx - CELL, cy - CELL, CELL * 2, CELL * 2)

  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(cx, cy + ry * 0.95, Math.max(2, rx * 0.9), ry * 0.25, 0, 0, Math.PI * 2)
  ctx.fill()

  const face = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry)
  face.addColorStop(0, gold ? '#fff3b0' : lighten(rim, 0.55))
  face.addColorStop(0.55, rim)
  face.addColorStop(1, darken(rim, 0.45))
  ctx.fillStyle = face
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = gold ? '#92400e' : darken(rim, 0.55)
  ctx.lineWidth = 2
  ctx.stroke()
  if (rx > 5) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx * 0.66, ry * 0.66, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function drawRunner(ctx: CanvasRenderingContext2D, runner: Runner, index: number, alpha: number) {
  const color = PLAYER_COLORS[index] ?? '#fff'
  // Do not slide across the whole board when a runner wraps around an edge.
  const jumpX = Math.abs(runner.x - runner.px) > 1
  const jumpY = Math.abs(runner.y - runner.py) > 1
  const x = at(jumpX ? runner.x : runner.px + (runner.x - runner.px) * alpha)
  const y = at(jumpY ? runner.y : runner.py + (runner.y - runner.py) * alpha)
  const r = CELL * 0.4
  ctx.fillStyle = 'rgba(0,0,0,0.4)'
  ctx.beginPath()
  ctx.ellipse(x + 1, y + r * 0.85, r * 0.9, r * 0.3, 0, 0, Math.PI * 2)
  ctx.fill()
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r * 1.1)
  body.addColorStop(0, lighten(color, 0.7))
  body.addColorStop(0.4, color)
  body.addColorStop(1, darken(color, 0.5))
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 2
  ctx.stroke()
  const v = DIR_VEC[runner.dir]
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.moveTo(x + v.x * (r + 6), y + v.y * (r + 6))
  ctx.lineTo(x + v.x * (r - 1) - v.y * 4.5, y + v.y * (r - 1) + v.x * 4.5)
  ctx.lineTo(x + v.x * (r - 1) + v.y * 4.5, y + v.y * (r - 1) - v.x * 4.5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.font = '800 14px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(index + 1), x, y + 1)
}

export function CoinDash({ onExit }: { onExit: () => void }) {
  const { t } = usePrefs()
  const [setup, setSetup] = useState<Setup>(() => makeSetup(2))
  const [speed, setSpeed] = useState(1)
  const [duration, setDuration] = useState(1)
  const [phase, setPhase] = useState<'setup' | 'play'>('setup')
  const [paused, setPaused] = useState(false)
  const [scores, setScores] = useState<number[]>([])
  const [left, setLeft] = useState(0)
  const [result, setResult] = useState<{ title: string; win: boolean } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runnersRef = useRef<Runner[]>([])
  const coinsRef = useRef<Coin[]>([])
  const fxRef = useRef<Fx[]>([])
  const elapsedRef = useRef(0)
  const lastDrawRef = useRef(0)

  const seats = setup.slots.slice(0, setup.count)
  const humans = useMemo(() => seats.map((s, i) => (s.bot ? -1 : i)).filter((i) => i >= 0), [seats])
  const over = result !== null
  const running = phase === 'play' && !paused && !over
  const interval = SPEEDS[speed] ?? 135
  const total = DURATIONS[duration] ?? 60
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)

  const begin = useCallback(() => {
    rememberNames(setup)
    const now = performance.now()
    const runners: Runner[] = setup.slots.slice(0, setup.count).map((slot, i) => ({ ...STARTS[i], px: STARTS[i].x, py: STARTS[i].y, score: 0, bot: slot.bot }))
    const coins: Coin[] = []
    for (let i = 0; i < 6; i += 1) spawn(runners, coins, now)
    elapsedRef.current = 0
    runnersRef.current = runners
    coinsRef.current = coins
    fxRef.current = []
    setScores(runners.map(() => 0))
    setLeft(total)
    setResult(null)
    setPaused(false)
    setPhase('play')
  }, [setup, total])

  const draw = useCallback(
    (alpha: number, now: number) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const dt = Math.min(0.05, (now - (lastDrawRef.current || now)) / 1000)
      lastDrawRef.current = now
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(boardImage(dpr), 0, 0)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      for (const coin of coinsRef.current) drawCoin(ctx, coin, now)
      runnersRef.current.forEach((runner, i) => drawRunner(ctx, runner, i, alpha))

      const fx = fxRef.current
      for (let i = fx.length - 1; i >= 0; i -= 1) {
        const p = fx[i]
        p.life -= dt
        if (p.life <= 0) {
          fx.splice(i, 1)
          continue
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        ctx.globalAlpha = Math.max(0, p.life / p.max)
        if (p.text) {
          ctx.fillStyle = p.color
          ctx.font = '800 16px sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText(p.text, p.x, p.y)
        } else {
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
    },
    [dpr],
  )

  useEffect(() => {
    if (phase === 'play' && !running) draw(1, performance.now())
  }, [phase, running, draw, result])

  const steer = useCallback((player: number, dir: Dir) => {
    const runner = runnersRef.current[player]
    if (runner) runner.dir = dir
  }, [])
  useKeyControls(running, humans, steer)

  const step = () => {
    const runners = runnersRef.current
    const coins = coinsRef.current
    const now = performance.now()
    const hits = advance(runners, coins, now)
    let good = false
    let bad = false
    for (const hit of hits) {
      const color = hit.value > 0 ? '#fde68a' : '#fb7185'
      if (fxRef.current.length < MAX_FX) fxRef.current.push({ x: at(hit.x), y: at(hit.y) - 6, vx: 0, vy: -46, life: 0.8, max: 0.8, color, size: 0, text: hit.value > 0 ? `+${hit.value}` : String(hit.value) })
      for (let k = 0; k < 6 && fxRef.current.length < MAX_FX; k += 1) {
        const angle = (k / 6) * Math.PI * 2 + Math.random() * 0.6
        fxRef.current.push({ x: at(hit.x), y: at(hit.y), vx: Math.cos(angle) * 70, vy: Math.sin(angle) * 70, life: 0.4, max: 0.4, color: hit.value > 0 ? (k % 2 ? '#fde68a' : PLAYER_COLORS[hit.player] ?? '#fff') : '#fb7185', size: 2.6 })
      }
      if (hit.human) {
        if (hit.value > 0) good = true
        else bad = true
      }
    }
    if (good) playScore()
    else if (bad) playBad()

    elapsedRef.current += interval / 1000
    const remaining = Math.max(0, Math.ceil(total - elapsedRef.current))
    setLeft((prev) => (prev === remaining ? prev : remaining))
    setScores((prev) => (prev.some((v, i) => v !== runners[i].score) ? runners.map((r) => r.score) : prev))

    if (remaining <= 0) {
      const top = Math.max(...runners.map((r) => r.score))
      const winners = runners.map((r, i) => (r.score === top ? i : -1)).filter((i) => i >= 0)
      const tie = runners.length > 1 && winners.length > 1
      setResult({ title: tie ? t('games.draw') : t('games.winner', { name: seatName(seats[winners[0] ?? 0], winners[0] ?? 0, t) }), win: !tie })
      playWin()
    }
  }

  useAnimLoop({ running, intervalMs: interval, step, draw })

  if (phase === 'setup') {
    return (
      <GameSetup title={t('games.coin')} setup={setup} onChange={setSetup} onStart={begin} note={t('games.coin_rule')}>
        <OptionRow label={t('games.speed')} value={speed} onChange={setSpeed} options={[t('games.slow'), t('games.normal'), t('games.fast'), t('games.turbo')].map((label, value) => ({ value, label }))} />
        <OptionRow label={t('games.duration')} value={duration} onChange={setDuration} options={DURATIONS.map((seconds, value) => ({ value, label: t('games.seconds', { n: String(seconds) }) }))} />
      </GameSetup>
    )
  }

  const top = Math.max(1, ...scores)
  return (
    <Stage className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {seats.map((slot, i) => (
          <PlayerBadge key={i} name={seatName(slot, i, t)} player={i} bot={slot.bot} score={scores[i] ?? 0} progress={(scores[i] ?? 0) / top} />
        ))}
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-3 py-2">
        <span className="text-xs font-semibold text-slate-300">{t('games.time')}</span>
        <div className="flex-1">
          <ProgressBar value={total > 0 ? left / total : 0} color={left <= 10 ? '#F43F5E' : '#F59E0B'} />
        </div>
        <span className="num w-12 text-right text-sm font-extrabold text-white">{t('games.seconds', { n: String(left) })}</span>
      </div>

      <div className="relative mx-auto w-full max-w-[440px]">
        <canvas
          ref={canvasRef}
          width={PIXELS * dpr}
          height={PIXELS * dpr}
          aria-label={t('games.coin')}
          className="aspect-square w-full rounded-[22px] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]"
          style={{ touchAction: 'none' }}
        />
        {result && <ResultOverlay win={result.win} title={result.title} onRestart={begin} onChange={() => setPhase('setup')} />}
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        {humans.map((player) => (
          <DPad key={player} color={PLAYER_COLORS[player] ?? '#fff'} label={seatName(seats[player], player, t)} onDir={(dir) => steer(player, dir)} />
        ))}
      </div>
      <p className="text-center text-xs text-slate-400 text-pretty">{humans.length > 0 ? t('games.controls_hint') : t('games.coin_rule')}</p>

      <ControlBar paused={paused} over={over} onPause={() => setPaused((p) => !p)} onRestart={begin} onChange={() => setPhase('setup')} onExit={onExit} />
    </Stage>
  )
}
