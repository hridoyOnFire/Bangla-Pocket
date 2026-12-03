import { useCallback, useEffect, useState } from 'react'
import { usePrefs } from '@/i18n/prefs'
import { playBad, playDice, playHover, playScore, playWin } from '@/lib/sfx'
import { ControlBar, DiceCube, PlayerBadge, ResultOverlay, Stage, Token3D, TokenDefs } from './gfx'
import { GameSetup, OptionRow, PLAYER_COLORS, makeSetup, rememberNames, seatName, type Setup } from './shared'

const LADDERS: Record<number, number> = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 }
const SNAKES: Record<number, number> = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 }
const SPEEDS = [260, 170, 100]
const SLIDE_MS = 42
const P = 'sl'
const SNAKE_COLORS = ['#22c55e', '#a855f7', '#f97316', '#ef4444', '#14b8a6']

type Pt = [number, number]

/** Centre of a square on the 10x10 board; square 1 is bottom left and rows snake back and forth. */
function squareXY(n: number): Pt {
  const row = Math.floor((n - 1) / 10)
  let col = (n - 1) % 10
  if (row % 2 === 1) col = 9 - col
  return [col + 0.5, 9 - row + 0.5]
}

/** Points along a wavy snake from its head (high square) to its tail (low square). */
function snakePoints(from: number, to: number, waves: number): Pt[] {
  const [x1, y1] = squareXY(from)
  const [x2, y2] = squareXY(to)
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const amp = Math.min(0.5, len * 0.1)
  const N = 24
  return Array.from({ length: N + 1 }, (_, k) => {
    const t = k / N
    const wave = Math.sin(t * Math.PI * waves) * amp * (0.35 + 0.65 * Math.min(1, t * 4))
    return [x1 + dx * t + (-dy / len) * wave, y1 + dy * t + (dx / len) * wave]
  })
}

const ladderPoints = (from: number, to: number): Pt[] => {
  const [x1, y1] = squareXY(from)
  const [x2, y2] = squareXY(to)
  return Array.from({ length: 11 }, (_, k) => [x1 + ((x2 - x1) * k) / 10, y1 + ((y2 - y1) * k) / 10])
}

const SNAKE_LIST = Object.entries(SNAKES).map(([from, to], i) => ({ from: Number(from), to, pts: snakePoints(Number(from), to, 2.5 + (i % 3)), color: SNAKE_COLORS[i % SNAKE_COLORS.length] }))
const poly = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

type Phase = 'roll' | 'rolling' | 'moving' | 'land' | 'slide' | 'over'

interface Slide {
  pts: Pt[]
  idx: number
  dest: number
  up: boolean
}

interface Game {
  names: string[]
  bots: boolean[]
  pos: number[]
  turns: number[]
  turn: number
  dice: number
  left: number
  phase: Phase
  winner: number
  note: string
  slide: Slide | null
}

function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = squareXY(from)
  const [x2, y2] = squareXY(to)
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const nx = (-dy / len) * 0.15
  const ny = (dx / len) * 0.15
  const rungs = Math.max(3, Math.floor(len / 0.5))
  return (
    <g strokeLinecap="round">
      <g stroke="rgba(0,0,0,0.4)" transform="translate(0.05 0.07)">
        <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} strokeWidth={0.1} />
        <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} strokeWidth={0.1} />
      </g>
      {Array.from({ length: rungs }, (_, k) => {
        const f = (k + 0.5) / rungs
        return <line key={k} x1={x1 + dx * f + nx} y1={y1 + dy * f + ny} x2={x1 + dx * f - nx} y2={y1 + dy * f - ny} stroke="#b9792f" strokeWidth={0.06} />
      })}
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#d99a4e" strokeWidth={0.095} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#d99a4e" strokeWidth={0.095} />
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#f7dca8" strokeWidth={0.03} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#f7dca8" strokeWidth={0.03} />
    </g>
  )
}

function SnakeArt({ pts, color }: { pts: Pt[]; color: string }) {
  const parts: [Pt[], number][] = [
    [pts.slice(0, 9), 0.32],
    [pts.slice(8, 17), 0.25],
    [pts.slice(16), 0.16],
  ]
  const head = pts[0]
  const next = pts[2]
  const angle = (Math.atan2(head[1] - next[1], head[0] - next[0]) * 180) / Math.PI
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <polyline points={poly(pts)} stroke="rgba(0,0,0,0.35)" strokeWidth={0.34} transform="translate(0.05 0.07)" />
      {parts.map(([part, width], i) => (
        <polyline key={i} points={poly(part)} stroke={color} strokeWidth={width} />
      ))}
      <polyline points={poly(pts.slice(1, 22))} stroke="rgba(255,255,255,0.5)" strokeWidth={0.07} strokeDasharray="0 0.2" />
      <g transform={`translate(${head[0]} ${head[1]}) rotate(${angle})`} stroke="none">
        <path d="M0.27 0 L0.46 0 M0.46 0 L0.54 -0.06 M0.46 0 L0.54 0.06" stroke="#ef4444" strokeWidth={0.04} fill="none" />
        <ellipse rx={0.29} ry={0.23} fill={color} />
        <ellipse rx={0.2} ry={0.14} cx={0.04} fill="rgba(255,255,255,0.18)" />
        <polygon points="0.2,0.13 0.27,0.13 0.235,0.24" fill="#fff" />
        <polygon points="0.2,-0.13 0.27,-0.13 0.235,-0.24" fill="#fff" />
        <circle cx={0.07} cy={-0.1} r={0.07} fill="#fff" />
        <circle cx={0.07} cy={0.1} r={0.07} fill="#fff" />
        <circle cx={0.09} cy={-0.1} r={0.035} fill="#0b1020" />
        <circle cx={0.09} cy={0.1} r={0.035} fill="#0b1020" />
      </g>
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={0.07} fill={color} stroke="none" />
    </g>
  )
}

const BOARD = (
  <g>
    <defs>
      <linearGradient id={`${P}-a`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{ stopColor: 'color-mix(in srgb, rgb(var(--lime)) 14%, #24336d)' }} />
        <stop offset="1" style={{ stopColor: 'color-mix(in srgb, rgb(var(--lime)) 10%, #1a2552)' }} />
      </linearGradient>
      <linearGradient id={`${P}-b`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{ stopColor: 'color-mix(in srgb, rgb(var(--sky)) 18%, #2d3f86)' }} />
        <stop offset="1" style={{ stopColor: 'color-mix(in srgb, rgb(var(--sky)) 12%, #22306a)' }} />
      </linearGradient>
    </defs>
    <rect x={-0.12} y={-0.12} width={10.24} height={10.24} rx={0.35} fill="#080b1c" strokeWidth={0.09} style={{ stroke: 'rgb(var(--lime) / 0.75)' }} />
    {Array.from({ length: 100 }, (_, i) => {
      const n = i + 1
      const [cx, cy] = squareXY(n)
      const dark = (Math.floor((n - 1) / 10) + ((n - 1) % 10)) % 2 === 0
      const fill = n === 100 ? '#8a6414' : n === 1 ? '#14663f' : `url(#${P}-${dark ? 'a' : 'b'})`
      return (
        <g key={n}>
          <rect x={cx - 0.46} y={cy - 0.46} width={0.92} height={0.92} rx={0.1} fill={fill} stroke="rgba(255,255,255,0.07)" strokeWidth={0.03} />
          <text x={cx - 0.38} y={cy - 0.24} fontSize={0.25} fill={n === 100 ? '#fde68a' : '#9fb0e0'} fontFamily="sans-serif" fontWeight={700}>
            {n === 100 ? '100' : n}
          </text>
        </g>
      )
    })}
    {Object.entries(LADDERS).map(([from, to]) => (
      <Ladder key={`l${from}`} from={Number(from)} to={to} />
    ))}
    {SNAKE_LIST.map((s) => (
      <SnakeArt key={`s${s.from}`} pts={s.pts} color={s.color} />
    ))}
  </g>
)

export function SnakeLadderGame({ onExit }: { onExit: () => void }) {
  const { t } = usePrefs()
  const [setup, setSetup] = useState<Setup>(() => makeSetup(2))
  const [exact, setExact] = useState(1)
  const [sixExtra, setSixExtra] = useState(1)
  const [speed, setSpeed] = useState(1)
  const [game, setGame] = useState<Game | null>(null)
  const delay = SPEEDS[speed] ?? 170

  const begin = useCallback(() => {
    rememberNames(setup)
    const seats = setup.slots.slice(0, setup.count)
    setGame({
      names: seats.map((slot, i) => seatName(slot, i, t)),
      bots: seats.map((slot) => slot.bot),
      pos: seats.map(() => 0),
      turns: seats.map(() => 0),
      turn: 0,
      dice: 1,
      left: 0,
      phase: 'roll',
      winner: -1,
      note: '',
      slide: null,
    })
  }, [setup, t])

  const roll = useCallback(() => {
    if (!game || game.phase !== 'roll') return
    playDice()
    setGame({ ...game, phase: 'rolling', note: '' })
  }, [game])

  const phase = game?.phase
  const turn = game?.turn ?? 0
  const isBot = game?.bots[turn] ?? false

  useEffect(() => {
    if (!game || !phase || phase === 'over') return
    let id = 0
    /** Ends the turn: records it, checks for a win and passes the dice on. */
    const settle = (g: Game, pos: number[], note: string): Game => {
      const seat = g.turn
      const turns = g.turns.map((v, i) => (i === seat ? v + 1 : v))
      if (pos[seat] === 100) {
        playWin()
        return { ...g, pos, turns, phase: 'over', winner: seat, note, slide: null }
      }
      const again = sixExtra === 1 && g.dice === 6
      return { ...g, pos, turns, phase: 'roll', turn: again ? seat : (seat + 1) % g.pos.length, note, slide: null }
    }

    if (phase === 'roll' && isBot) {
      id = window.setTimeout(roll, delay * 3)
    } else if (phase === 'rolling') {
      id = window.setTimeout(() => {
        const dice = 1 + Math.floor(Math.random() * 6)
        if (exact === 1 && game.pos[game.turn] + dice > 100) setGame(settle({ ...game, dice }, game.pos, t('games.no_move')))
        else setGame({ ...game, dice, left: dice, phase: 'moving' })
      }, 750)
    } else if (phase === 'moving') {
      id = window.setTimeout(() => {
        playHover()
        const pos = game.pos.map((p, i) => (i === game.turn ? p + 1 : p))
        setGame({ ...game, pos, left: game.left - 1, phase: game.left - 1 > 0 ? 'moving' : 'land' })
      }, delay)
    } else if (phase === 'land') {
      id = window.setTimeout(() => {
        const at = game.pos[game.turn]
        const ladder = LADDERS[at]
        const snake = SNAKES[at]
        const dest = ladder ?? snake
        if (dest === undefined) {
          setGame(settle(game, game.pos, ''))
          return
        }
        if (ladder !== undefined) playScore()
        else playBad()
        const pts = ladder !== undefined ? ladderPoints(at, dest) : (SNAKE_LIST.find((s) => s.from === at)?.pts ?? [])
        setGame({ ...game, phase: 'slide', slide: { pts, idx: 0, dest, up: ladder !== undefined } })
      }, delay * 1.4)
    } else if (phase === 'slide' && game.slide) {
      const slide = game.slide
      id = window.setTimeout(() => {
        if (slide.idx + 1 < slide.pts.length) setGame({ ...game, slide: { ...slide, idx: slide.idx + 1 } })
        else setGame(settle(game, game.pos.map((p, i) => (i === game.turn ? slide.dest : p)), ''))
      }, SLIDE_MS)
    }
    return () => window.clearTimeout(id)
  }, [game, phase, isBot, delay, exact, sixExtra, roll, t])

  if (!game) {
    return (
      <GameSetup title={t('games.snl')} setup={setup} onChange={setSetup} onStart={begin} note={setup.count === 1 ? t('games.snl_solo') : undefined}>
        <OptionRow label={t('games.exact')} value={exact} onChange={setExact} options={[{ value: 1, label: t('games.on') }, { value: 0, label: t('games.off') }]} />
        <OptionRow label={t('games.six_extra')} value={sixExtra} onChange={setSixExtra} options={[{ value: 1, label: t('games.on') }, { value: 0, label: t('games.off') }]} />
        <OptionRow label={t('games.speed')} value={speed} onChange={setSpeed} options={[t('games.slow'), t('games.normal'), t('games.fast')].map((label, value) => ({ value, label }))} />
      </GameSetup>
    )
  }

  const pieces = game.pos
    .map((p, i) => {
      const sliding = game.slide && game.phase === 'slide' && i === game.turn
      const [x, y] = sliding ? (game.slide?.pts[game.slide.idx] ?? squareXY(Math.max(1, p))) : squareXY(Math.max(1, p))
      return { i, p, sliding: !!sliding, x: x + ((i % 2) - 0.5) * 0.26, y: y + (Math.floor(i / 2) - 0.5) * 0.24 + 0.06 }
    })
    .sort((a, b) => Number(a.i === game.turn) - Number(b.i === game.turn))

  return (
    <Stage className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {game.names.map((name, i) => (
          <PlayerBadge key={i} name={name} player={i} bot={game.bots[i]} active={game.turn === i && game.phase !== 'over'} score={game.pos[i]} progress={game.pos[i] / 100} />
        ))}
      </div>

      <div className="relative mx-auto w-full max-w-[460px]">
        <svg viewBox="-0.12 -0.12 10.24 10.24" className="w-full rounded-[22px] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]" role="img" aria-label={t('games.snl')}>
          <TokenDefs prefix={P} />
          {BOARD}
          {pieces.map(({ i, p, sliding, x, y }) => {
            const active = i === game.turn && game.phase !== 'over'
            const stepping = active && game.phase === 'moving'
            return (
              <g
                key={i}
                style={{
                  transform: `translate(${x}px, ${y}px)`,
                  transition: sliding ? `transform ${SLIDE_MS + 20}ms linear` : stepping ? 'transform 0.16s ease-out' : 'transform 0.3s ease-out',
                }}
              >
                <g key={stepping ? p : 'still'} className={stepping ? 'gx-hop' : undefined}>
                  <Token3D player={i} r={0.25} prefix={P} glow={active && game.phase === 'roll'} label={i + 1} />
                </g>
              </g>
            )
          })}
        </svg>
        {game.phase === 'over' && (
          <ResultOverlay
            win
            title={t('games.winner', { name: game.names[game.winner] ?? '' })}
            sub={`${t('games.turns')}: ${game.turns[game.winner]}`}
            onRestart={begin}
            onChange={() => setGame(null)}
          />
        )}
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/25 p-3">
        <DiceCube value={game.dice} rolling={game.phase === 'rolling'} />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="size-3 shrink-0 rounded-full" style={{ background: PLAYER_COLORS[game.turn], boxShadow: `0 0 10px ${PLAYER_COLORS[game.turn]}` }} />
            <span className="truncate">{t('games.turn', { name: game.names[game.turn] ?? '' })}</span>
          </p>
          <p className="min-h-4 text-xs text-slate-300">{game.note || (game.phase === 'roll' ? '' : t('games.rolled', { n: String(game.dice) }))}</p>
          <button type="button" onClick={roll} disabled={game.phase !== 'roll' || isBot} className="gx-roll">
            {t('games.roll')}
          </button>
        </div>
      </div>

      <ControlBar onRestart={begin} onChange={() => setGame(null)} onExit={onExit} />
    </Stage>
  )
}
