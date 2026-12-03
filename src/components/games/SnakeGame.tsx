import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePrefs } from '@/i18n/prefs'
import { playBad, playScore, playWin } from '@/lib/sfx'
import { ControlBar, PlayerBadge, ResultOverlay, Stage } from './gfx'
import { darken, lighten, rgba, themeKey, themeRgb, tint } from './colors'
import {
  ALL_DIRS,
  DIR_VEC,
  DPad,
  GameSetup,
  OPPOSITE,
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

const COLS = 20
const ROWS = 20
const CELL = 24
const SIZE = COLS * CELL
const SPEEDS = [190, 130, 85, 55]
const TARGETS = [10, 20, 40, 0]
const MAX_PARTICLES = 40

interface Pt {
  x: number
  y: number
}

interface Snake {
  body: Pt[]
  prev: Pt[]
  dir: Dir
  pending: Dir
  alive: boolean
  score: number
  bot: boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
}

const STARTS: { x: number; y: number; dir: Dir }[] = [
  { x: 4, y: 4, dir: 'right' },
  { x: 15, y: 15, dir: 'left' },
  { x: 15, y: 4, dir: 'down' },
  { x: 4, y: 15, dir: 'up' },
]

const keyOf = (x: number, y: number) => y * COLS + x
const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS

function makeSnake(index: number, bot: boolean): Snake {
  const start = STARTS[index] ?? STARTS[0]
  const back = DIR_VEC[OPPOSITE[start.dir]]
  const body = [0, 1, 2].map((i) => ({ x: start.x + back.x * i, y: start.y + back.y * i }))
  return { body, prev: body.map((p) => ({ ...p })), dir: start.dir, pending: start.dir, alive: true, score: 0, bot }
}

function blockedCells(snakes: Snake[]): Uint8Array {
  const grid = new Uint8Array(COLS * ROWS)
  for (const snake of snakes) {
    if (!snake.alive) continue
    // The tail leaves its cell on the next move, so it does not block.
    for (let i = 0; i < snake.body.length - 1; i += 1) grid[keyOf(snake.body[i].x, snake.body[i].y)] = 1
  }
  return grid
}

/** Breadth-first search to the nearest food; falls back to a safe move. */
function aiPick(snake: Snake, snakes: Snake[], foods: Pt[]): Dir {
  const blocked = blockedCells(snakes)
  const head = snake.body[0]
  const foodSet = new Set(foods.map((f) => keyOf(f.x, f.y)))
  const safe = ALL_DIRS.filter((dir) => {
    if (dir === OPPOSITE[snake.dir]) return false
    const nx = head.x + DIR_VEC[dir].x
    const ny = head.y + DIR_VEC[dir].y
    return inside(nx, ny) && !blocked[keyOf(nx, ny)]
  })
  if (safe.length === 0) return snake.dir

  const firstStep = new Map<number, Dir>()
  const queue: Pt[] = []
  for (const dir of safe) {
    const p = { x: head.x + DIR_VEC[dir].x, y: head.y + DIR_VEC[dir].y }
    firstStep.set(keyOf(p.x, p.y), dir)
    queue.push(p)
  }
  for (let q = 0; q < queue.length; q += 1) {
    const cur = queue[q]
    const first = firstStep.get(keyOf(cur.x, cur.y))!
    if (foodSet.has(keyOf(cur.x, cur.y))) return first
    for (const dir of ALL_DIRS) {
      const nx = cur.x + DIR_VEC[dir].x
      const ny = cur.y + DIR_VEC[dir].y
      const k = keyOf(nx, ny)
      if (!inside(nx, ny) || blocked[k] || firstStep.has(k) || (nx === head.x && ny === head.y)) continue
      firstStep.set(k, first)
      queue.push({ x: nx, y: ny })
    }
  }
  return safe[Math.floor(Math.random() * safe.length)]
}

function spawnFood(snakes: Snake[], foods: Pt[]): Pt | undefined {
  const taken = new Set<number>(foods.map((f) => keyOf(f.x, f.y)))
  for (const snake of snakes) if (snake.alive) for (const seg of snake.body) taken.add(keyOf(seg.x, seg.y))
  for (let tries = 0; tries < 60; tries += 1) {
    const x = Math.floor(Math.random() * COLS)
    const y = Math.floor(Math.random() * ROWS)
    if (!taken.has(keyOf(x, y))) return { x, y }
  }
  return undefined
}

/** Moves every snake one step: steering, growth, crashes and food respawns. Mutates the arrays it is given. */
function advance(snakes: Snake[], foods: Pt[]): { ate: boolean; humanDied: boolean; eaten: { x: number; y: number; index: number }[] } {
  for (const s of snakes) {
    if (!s.alive) continue
    s.prev = s.body.map((p) => ({ ...p }))
    if (s.bot) s.pending = aiPick(s, snakes, foods)
    if (s.pending !== OPPOSITE[s.dir]) s.dir = s.pending
  }
  const next = snakes.map((s) => (s.alive ? { x: s.body[0].x + DIR_VEC[s.dir].x, y: s.body[0].y + DIR_VEC[s.dir].y } : undefined))
  const grows = next.map((n) => !!n && foods.some((f) => f.x === n.x && f.y === n.y))
  const blocked = new Uint8Array(COLS * ROWS)
  snakes.forEach((s, i) => {
    if (!s.alive) return
    const keep = grows[i] ? s.body.length : s.body.length - 1
    for (let k = 0; k < keep; k += 1) blocked[keyOf(s.body[k].x, s.body[k].y)] = 1
  })
  const dying = new Set<number>()
  next.forEach((n, i) => {
    if (!n) return
    if (!inside(n.x, n.y) || blocked[keyOf(n.x, n.y)]) dying.add(i)
    next.forEach((m, j) => {
      if (j !== i && m && m.x === n.x && m.y === n.y) dying.add(i)
    })
  })

  let ate = false
  let humanDied = false
  const eaten: { x: number; y: number; index: number }[] = []
  snakes.forEach((s, i) => {
    const n = next[i]
    if (!s.alive || !n) return
    if (dying.has(i)) {
      s.alive = false
      s.body = []
      if (!s.bot) humanDied = true
      return
    }
    s.body.unshift(n)
    if (grows[i]) {
      s.score += 1
      const index = foods.findIndex((f) => f.x === n.x && f.y === n.y)
      foods.splice(index, 1)
      eaten.push({ x: n.x, y: n.y, index: i })
      const fresh = spawnFood(snakes, foods)
      if (fresh) foods.push(fresh)
      if (!s.bot) ate = true
    } else {
      s.body.pop()
    }
  })
  return { ate, humanDied, eaten }
}

/* ---------- drawing ---------- */

let background: HTMLCanvasElement | undefined
let backgroundKey = ''

/** The board is painted once into an off-screen canvas and copied every frame. */
function boardImage(dpr: number): HTMLCanvasElement {
  const key = `${themeKey()}|${dpr}`
  if (background && backgroundKey === key) return background
  const canvas = document.createElement('canvas')
  canvas.width = SIZE * dpr
  canvas.height = SIZE * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.scale(dpr, dpr)
  const base = ctx.createLinearGradient(0, 0, SIZE, SIZE)
  const lime = themeRgb('--lime')
  const sky = themeRgb('--sky')
  base.addColorStop(0, tint([14, 21, 54], lime, 0.16))
  base.addColorStop(1, tint([7, 10, 26], sky, 0.07))
  ctx.fillStyle = base
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = rgba(sky, 0.05)
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL)
      }
    }
  }
  ctx.strokeStyle = rgba(lime, 0.55)
  ctx.lineWidth = 3
  ctx.strokeRect(1.5, 1.5, SIZE - 3, SIZE - 3)
  background = canvas
  backgroundKey = key
  return canvas
}

const center = (v: number) => v * CELL + CELL / 2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function drawFood(ctx: CanvasRenderingContext2D, food: Pt, now: number) {
  const cx = center(food.x)
  const cy = center(food.y)
  const phase = now / 330 + food.x * 1.7 + food.y * 0.9
  const pulse = (Math.sin(phase) + 1) / 2
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL * (0.8 + 0.25 * pulse))
  glow.addColorStop(0, 'rgba(255,214,90,0.5)')
  glow.addColorStop(1, 'rgba(255,214,90,0)')
  ctx.fillStyle = glow
  ctx.fillRect(cx - CELL, cy - CELL, CELL * 2, CELL * 2)

  const ring = ((now / 1000 + food.x * 0.13 + food.y * 0.07) % 1)
  ctx.strokeStyle = `rgba(255,214,90,${(1 - ring) * 0.6})`
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, CELL * (0.3 + 0.5 * ring), 0, Math.PI * 2)
  ctx.stroke()

  const r = CELL * (0.3 + 0.03 * pulse)
  const coin = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r)
  coin.addColorStop(0, '#fff6c2')
  coin.addColorStop(0.5, '#fbbf24')
  coin.addColorStop(1, '#b45309')
  ctx.fillStyle = coin
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(120,53,15,0.55)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath()
  ctx.ellipse(cx - r * 0.35, cy - r * 0.4, r * 0.28, r * 0.14, -0.6, 0, Math.PI * 2)
  ctx.fill()
}

/** Traces a path from the tail to the head, shifted down by dy pixels. */
function trace(ctx: CanvasRenderingContext2D, pts: Pt[], dy: number) {
  ctx.beginPath()
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    if (i === pts.length - 1) ctx.moveTo(pts[i].x, pts[i].y + dy)
    else ctx.lineTo(pts[i].x, pts[i].y + dy)
  }
}

function drawSnake(ctx: CanvasRenderingContext2D, snake: Snake, index: number, alpha: number, now: number) {
  const color = PLAYER_COLORS[index] ?? '#fff'
  const light = lighten(color, 0.3)
  const dark = darken(color, 0.4)
  const pts = snake.body.map((seg, i) => {
    const from = snake.prev[i] ?? seg
    return { x: center(lerp(from.x, seg.x, alpha)), y: center(lerp(from.y, seg.y, alpha)) }
  })
  const n = pts.length

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  trace(ctx, pts, 2)
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'
  ctx.lineWidth = CELL * 0.7
  ctx.stroke()

  trace(ctx, pts, 0)
  ctx.strokeStyle = dark
  ctx.lineWidth = CELL * 0.72
  ctx.stroke()

  // Segments from tail to head, slightly larger toward the head, with alternating bands.
  for (let i = n - 1; i >= 1; i -= 1) {
    const taper = 0.3 + 0.12 * (1 - i / n)
    ctx.fillStyle = i % 2 === 0 ? color : light
    ctx.beginPath()
    ctx.arc(pts[i].x, pts[i].y, CELL * taper, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.beginPath()
    ctx.arc(pts[i].x - 2, pts[i].y - 2.5, CELL * taper * 0.4, 0, Math.PI * 2)
    ctx.fill()
  }

  const head = pts[0]
  const v = DIR_VEC[snake.dir]
  const halo = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, CELL * 1.1)
  halo.addColorStop(0, `${color}88`)
  halo.addColorStop(1, `${color}00`)
  ctx.fillStyle = halo
  ctx.fillRect(head.x - CELL * 1.2, head.y - CELL * 1.2, CELL * 2.4, CELL * 2.4)

  if (Math.floor(now / 380) % 3 === 0) {
    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 1.6
    const tx = head.x + v.x * CELL * 0.5
    const ty = head.y + v.y * CELL * 0.5
    ctx.beginPath()
    ctx.moveTo(head.x + v.x * CELL * 0.3, head.y + v.y * CELL * 0.3)
    ctx.lineTo(tx + v.x * 5, ty + v.y * 5)
    ctx.moveTo(tx + v.x * 5, ty + v.y * 5)
    ctx.lineTo(tx + v.x * 8 - v.y * 3, ty + v.y * 8 + v.x * 3)
    ctx.moveTo(tx + v.x * 5, ty + v.y * 5)
    ctx.lineTo(tx + v.x * 8 + v.y * 3, ty + v.y * 8 - v.x * 3)
    ctx.stroke()
  }

  const hg = ctx.createRadialGradient(head.x - 3, head.y - 4, 1, head.x, head.y, CELL * 0.46)
  hg.addColorStop(0, lighten(color, 0.6))
  hg.addColorStop(0.5, color)
  hg.addColorStop(1, dark)
  ctx.fillStyle = hg
  ctx.beginPath()
  ctx.arc(head.x, head.y, CELL * 0.45, 0, Math.PI * 2)
  ctx.fill()
  for (const side of [-1, 1]) {
    const ex = head.x + v.x * 4 - v.y * side * 5.5
    const ey = head.y + v.y * 4 + v.x * side * 5.5
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(ex, ey, 3.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0b1020'
    ctx.beginPath()
    ctx.arc(ex + v.x * 1.4, ey + v.y * 1.4, 1.9, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function SnakeGame({ onExit }: { onExit: () => void }) {
  const { t } = usePrefs()
  const [setup, setSetup] = useState<Setup>(() => makeSetup(2))
  const [speed, setSpeed] = useState(1)
  const [target, setTarget] = useState(1)
  const [phase, setPhase] = useState<'setup' | 'play'>('setup')
  const [paused, setPaused] = useState(false)
  const [scores, setScores] = useState<number[]>([])
  const [alive, setAlive] = useState<boolean[]>([])
  const [result, setResult] = useState<{ title: string; win: boolean } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const snakesRef = useRef<Snake[]>([])
  const foodsRef = useRef<Pt[]>([])
  const particlesRef = useRef<Particle[]>([])
  const lastDrawRef = useRef(0)
  const swipeRef = useRef<Pt | null>(null)

  const seats = setup.slots.slice(0, setup.count)
  const humans = useMemo(() => seats.map((s, i) => (s.bot ? -1 : i)).filter((i) => i >= 0), [seats])
  const over = result !== null
  const running = phase === 'play' && !paused && !over
  const goal = TARGETS[target] ?? 0
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)

  const begin = useCallback(() => {
    rememberNames(setup)
    const snakes = setup.slots.slice(0, setup.count).map((slot, i) => makeSnake(i, slot.bot))
    const foods: Pt[] = []
    for (let i = 0; i < 2 + setup.count; i += 1) {
      const f = spawnFood(snakes, foods)
      if (f) foods.push(f)
    }
    snakesRef.current = snakes
    foodsRef.current = foods
    particlesRef.current = []
    setScores(snakes.map(() => 0))
    setAlive(snakes.map(() => true))
    setResult(null)
    setPaused(false)
    setPhase('play')
  }, [setup])

  /** Paints one frame; alpha is how far the snakes are between their last two steps. */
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
      for (const food of foodsRef.current) drawFood(ctx, food, now)
      snakesRef.current.forEach((snake, i) => snake.alive && drawSnake(ctx, snake, i, alpha, now))

      const particles = particlesRef.current
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]
        p.life -= dt
        if (p.life <= 0) {
          particles.splice(i, 1)
          continue
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += 60 * dt
        ctx.globalAlpha = Math.max(0, p.life / p.max)
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * (p.life / p.max)), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    },
    [dpr],
  )

  // Paint a still frame whenever the game is not running (start, pause, game over).
  useEffect(() => {
    if (phase === 'play' && !running) draw(1, performance.now())
  }, [phase, running, draw, result])

  const steer = useCallback((player: number, dir: Dir) => {
    const snake = snakesRef.current[player]
    if (snake?.alive && dir !== OPPOSITE[snake.dir]) snake.pending = dir
  }, [])
  useKeyControls(running, humans, steer)

  const step = () => {
    const snakes = snakesRef.current
    const foods = foodsRef.current
    const { ate, humanDied, eaten } = advance(snakes, foods)
    if (ate) playScore()
    if (humanDied) playBad()
    for (const bite of eaten) {
      const colors = ['#ffd54a', PLAYER_COLORS[bite.index] ?? '#fff', '#ffffff']
      for (let k = 0; k < 8 && particlesRef.current.length < MAX_PARTICLES; k += 1) {
        const angle = (k / 8) * Math.PI * 2 + Math.random() * 0.5
        const speedPx = 40 + Math.random() * 60
        particlesRef.current.push({ x: center(bite.x), y: center(bite.y), vx: Math.cos(angle) * speedPx, vy: Math.sin(angle) * speedPx - 20, life: 0.5, max: 0.5, color: colors[k % 3], size: 2.4 + Math.random() * 1.6 })
      }
    }
    setScores((prev) => (prev.some((v, i) => v !== snakes[i].score) ? snakes.map((s) => s.score) : prev))
    setAlive((prev) => (prev.some((v, i) => v !== snakes[i].alive) ? snakes.map((s) => s.alive) : prev))

    const living = snakes.filter((s) => s.alive).length
    const reached = goal > 0 ? snakes.findIndex((s) => s.score >= goal) : -1
    const done = (title: string, win: boolean) => {
      setResult({ title, win })
      if (win) playWin()
    }
    if (reached >= 0) return done(t('games.winner', { name: seatName(seats[reached], reached, t) }), true)
    if (snakes.length === 1 ? living === 0 : living <= 1) {
      if (snakes.length === 1) return done(t('games.game_over'), false)
      const winner = snakes.findIndex((s) => s.alive)
      if (winner >= 0) return done(t('games.winner', { name: seatName(seats[winner], winner, t) }), true)
      return done(t('games.draw'), false)
    }
  }

  useAnimLoop({ running, intervalMs: SPEEDS[speed] ?? 130, step, draw })

  if (phase === 'setup') {
    return (
      <GameSetup title={t('games.snake')} setup={setup} onChange={setSetup} onStart={begin}>
        <OptionRow label={t('games.speed')} value={speed} onChange={setSpeed} options={[t('games.slow'), t('games.normal'), t('games.fast'), t('games.turbo')].map((label, value) => ({ value, label }))} />
        <OptionRow label={t('games.target')} value={target} onChange={setTarget} options={TARGETS.map((g, value) => ({ value, label: g === 0 ? t('games.endless') : String(g) }))} />
      </GameSetup>
    )
  }

  return (
    <Stage className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {seats.map((slot, i) => (
          <PlayerBadge key={i} name={seatName(slot, i, t)} player={i} bot={slot.bot} dim={alive[i] === false} score={scores[i] ?? 0} progress={goal > 0 ? (scores[i] ?? 0) / goal : undefined} />
        ))}
      </div>

      <div className="relative mx-auto w-full max-w-[440px]">
        <canvas
          ref={canvasRef}
          width={SIZE * dpr}
          height={SIZE * dpr}
          aria-label={t('games.snake')}
          className="aspect-square w-full rounded-[22px] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]"
          style={{ touchAction: 'none' }}
          onPointerDown={(event) => {
            swipeRef.current = { x: event.clientX, y: event.clientY }
          }}
          onPointerUp={(event) => {
            const start = swipeRef.current
            swipeRef.current = null
            const first = humans[0]
            if (!start || first === undefined) return
            const dx = event.clientX - start.x
            const dy = event.clientY - start.y
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
            steer(first, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
          }}
        />
        {result && <ResultOverlay win={result.win} title={result.title} onRestart={begin} onChange={() => setPhase('setup')} />}
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        {humans.map((player) => (
          <DPad key={player} color={PLAYER_COLORS[player] ?? '#fff'} label={seatName(seats[player], player, t)} onDir={(dir) => steer(player, dir)} />
        ))}
      </div>
      {humans.length > 0 && <p className="text-center text-xs text-slate-400 text-pretty">{t('games.controls_hint')}</p>}

      <ControlBar paused={paused} over={over} onPause={() => setPaused((p) => !p)} onRestart={begin} onChange={() => setPhase('setup')} onExit={onExit} />
    </Stage>
  )
}
