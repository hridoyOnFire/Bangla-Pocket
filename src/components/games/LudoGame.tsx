import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePrefs } from '@/i18n/prefs'
import { playBad, playDice, playHover, playScore, playWin } from '@/lib/sfx'
import { DiceCube, ControlBar, PlayerBadge, ResultOverlay, Stage, Token3D, TokenDefs } from './gfx'
import { darken, lighten } from './colors'
import { GameSetup, OptionRow, PLAYER_COLORS, makeSetup, rememberNames, seatName, type Setup } from './shared'

type Cell = [number, number] // [col, row]

const range = (from: number, to: number) => {
  const out: number[] = []
  const step = from <= to ? 1 : -1
  for (let v = from; v !== to + step; v += step) out.push(v)
  return out
}

/** The 52 squares of the loop, clockwise, starting at the first player's start square. */
const TRACK: Cell[] = [
  ...range(1, 5).map((c): Cell => [c, 6]),
  ...range(5, 0).map((r): Cell => [6, r]),
  [7, 0],
  [8, 0],
  ...range(1, 5).map((r): Cell => [8, r]),
  ...range(9, 14).map((c): Cell => [c, 6]),
  [14, 7],
  [14, 8],
  ...range(13, 9).map((c): Cell => [c, 8]),
  ...range(9, 14).map((r): Cell => [8, r]),
  [7, 14],
  [6, 14],
  ...range(13, 9).map((r): Cell => [6, r]),
  ...range(5, 0).map((c): Cell => [c, 8]),
  [0, 7],
  [0, 6],
]

const HOME_COL: Cell[][] = [
  range(1, 5).map((c): Cell => [c, 7]),
  range(1, 5).map((r): Cell => [7, r]),
  range(13, 9).map((c): Cell => [c, 7]),
  range(13, 9).map((r): Cell => [7, r]),
]
const START = [0, 13, 26, 39]
const SAFE = new Set([0, 13, 26, 39, 8, 21, 34, 47])
const YARD: Cell[] = [[0, 0], [9, 0], [9, 9], [0, 9]]
const BASE: [number, number][][] = [
  [[2, 2], [4, 2], [2, 4], [4, 4]],
  [[11, 2], [13, 2], [11, 4], [13, 4]],
  [[11, 11], [13, 11], [11, 13], [13, 13]],
  [[2, 11], [4, 11], [2, 13], [4, 13]],
]
const FINISH = 56
const FINAL_SPOT: [number, number][] = [[6.9, 7.5], [7.5, 6.9], [8.1, 7.5], [7.5, 8.1]]
const BOT_DELAY = [1000, 650, 380]
const HOP_MS = 150
const P = 'lu'

type Phase = 'roll' | 'rolling' | 'move' | 'hop' | 'pass' | 'over'

interface Hop {
  seat: number
  token: number
  cur: number
  to: number
  hits: [number, number][]
}

interface Game {
  colors: number[]
  humans: boolean[]
  bots: boolean[]
  names: string[]
  pos: number[][]
  turn: number
  dice: number
  phase: Phase
  winner: number
  hop: Hop | null
}

function tokenXY(color: number, index: number, pos: number): [number, number] {
  if (pos < 0) return BASE[color][index]
  const spread = (a: number, b: number): [number, number] => [a + ((index % 2) - 0.5) * 0.26, b + (((index >> 1) % 2) - 0.5) * 0.26]
  if (pos <= 50) {
    const cell = TRACK[(START[color] + pos) % 52]
    return spread(cell[0] + 0.5, cell[1] + 0.5)
  }
  if (pos < FINISH) {
    const cell = HOME_COL[color][pos - 51]
    return spread(cell[0] + 0.5, cell[1] + 0.5)
  }
  const spot = FINAL_SPOT[color]
  return [spot[0] + ((index % 2) - 0.5) * 0.3, spot[1] + (((index >> 1) % 2) - 0.5) * 0.3]
}

function movable(game: Game, seat: number, dice: number): number[] {
  return game.pos[seat].map((p, i) => ((p < 0 && dice === 6) || (p >= 0 && p + dice <= FINISH) ? i : -1)).filter((i) => i >= 0)
}

/** Whether moving this token would capture an opponent, and the square it lands on. */
function captureAt(game: Game, seat: number, token: number, dice: number): { to: number; hits: [number, number][] } {
  const from = game.pos[seat][token]
  const to = from < 0 ? 0 : from + dice
  const hits: [number, number][] = []
  if (to <= 50) {
    const abs = (START[game.colors[seat]] + to) % 52
    if (!SAFE.has(abs)) {
      game.pos.forEach((tokens, other) => {
        if (other === seat) return
        tokens.forEach((p, i) => {
          if (p >= 0 && p <= 50 && (START[game.colors[other]] + p) % 52 === abs) hits.push([other, i])
        })
      })
    }
  }
  return { to, hits }
}

const nextSeat = (game: Game, from: number) => (from + 1) % game.colors.length

function pickBot(game: Game, seat: number, options: number[]): number {
  let best = options[0]
  let bestScore = -Infinity
  for (const token of options) {
    const { to, hits } = captureAt(game, seat, token, game.dice)
    const from = game.pos[seat][token]
    let score = to * 0.3
    if (hits.length) score += 100
    if (to === FINISH) score += 80
    if (from < 0) score += 60
    if (to > 50) score += 40
    if (to <= 50 && SAFE.has((START[game.colors[seat]] + to) % 52)) score += 20
    if (score > bestScore) {
      bestScore = score
      best = token
    }
  }
  return best
}

/** Moves a token to its final square, applies captures and decides whose turn comes next. */
function settle(game: Game, hop: Hop): Game {
  const pos = game.pos.map((row) => [...row])
  pos[hop.seat][hop.token] = hop.to
  for (const [other, i] of hop.hits) pos[other][i] = -1
  if (pos[hop.seat].every((p) => p === FINISH)) return { ...game, pos, hop: null, phase: 'over', winner: hop.seat }
  const extra = game.dice === 6 || hop.hits.length > 0 || hop.to === FINISH
  return { ...game, pos, hop: null, phase: 'roll', turn: extra ? hop.seat : nextSeat(game, hop.seat) }
}

function starPoints(cx: number, cy: number, outer: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : outer * 0.45
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    return `${(cx + Math.cos(a) * r).toFixed(3)},${(cy + Math.sin(a) * r).toFixed(3)}`
  }).join(' ')
}

const BOARD = (
  <g>
    <defs>
      {PLAYER_COLORS.map((color, i) => (
        <linearGradient key={i} id={`${P}-yard-${i}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={lighten(color, 0.1)} />
          <stop offset="1" stopColor={darken(color, 0.45)} />
        </linearGradient>
      ))}
      <linearGradient id={`${P}-cell`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: 'color-mix(in srgb, rgb(var(--lime)) 7%, #ffffff)' }} />
        <stop offset="1" style={{ stopColor: 'color-mix(in srgb, rgb(var(--lime)) 14%, #d5deee)' }} />
      </linearGradient>
      <radialGradient id={`${P}-jewel`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.5" style={{ stopColor: 'rgb(var(--lime))' }} />
        <stop offset="1" style={{ stopColor: 'color-mix(in srgb, rgb(var(--lime)) 40%, #000)' }} />
      </radialGradient>
    </defs>
    <rect width="15" height="15" fill="#0a0f24" />
    <rect width="15" height="15" style={{ fill: 'rgb(var(--lime) / 0.12)' }} />
    {PLAYER_COLORS.map((color, c) => {
      const [bx, by] = YARD[c]
      return (
        <g key={c}>
          <rect x={bx + 0.08} y={by + 0.08} width={5.84} height={5.84} rx={0.7} fill={`url(#${P}-yard-${c})`} />
          <rect x={bx + 0.9} y={by + 0.9} width={4.2} height={4.2} rx={1} fill="rgba(5,8,22,0.55)" stroke="rgba(255,255,255,0.28)" strokeWidth={0.05} />
          {BASE[c].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={0.62} fill="rgba(0,0,0,0.45)" stroke={lighten(color, 0.5)} strokeWidth={0.07} />
          ))}
          {HOME_COL[c].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.14} fill={color} stroke={lighten(color, 0.55)} strokeWidth={0.04} />
          ))}
        </g>
      )
    })}
    {TRACK.map(([x, y], i) => {
      const start = START.indexOf(i)
      return (
        <g key={i}>
          <rect
            x={x + 0.04}
            y={y + 0.04}
            width={0.92}
            height={0.92}
            rx={0.14}
            fill={start >= 0 ? PLAYER_COLORS[start] : `url(#${P}-cell)`}
            stroke={start >= 0 ? lighten(PLAYER_COLORS[start], 0.55) : '#9aa8c4'}
            strokeWidth={0.04}
          />
          {start >= 0 && <circle cx={x + 0.5} cy={y + 0.5} r={0.22} fill="none" stroke="#fff" strokeWidth={0.07} />}
          {SAFE.has(i) && start < 0 && <polygon points={starPoints(x + 0.5, y + 0.52, 0.34)} style={{ fill: 'rgb(var(--sun))' }} stroke="rgba(0,0,0,0.45)" strokeWidth={0.03} />}
        </g>
      )
    })}
    <polygon points="6,6 6,9 7.5,7.5" fill={PLAYER_COLORS[0]} stroke="#0a0f24" strokeWidth={0.05} />
    <polygon points="6,6 9,6 7.5,7.5" fill={PLAYER_COLORS[1]} stroke="#0a0f24" strokeWidth={0.05} />
    <polygon points="9,6 9,9 7.5,7.5" fill={PLAYER_COLORS[2]} stroke="#0a0f24" strokeWidth={0.05} />
    <polygon points="6,9 9,9 7.5,7.5" fill={PLAYER_COLORS[3]} stroke="#0a0f24" strokeWidth={0.05} />
    <circle cx={7.5} cy={7.5} r={0.5} fill={`url(#${P}-jewel)`} stroke="#fff" strokeWidth={0.06} />
    <rect x={0.04} y={0.04} width={14.92} height={14.92} rx={0.5} fill="none" strokeWidth={0.1} style={{ stroke: 'rgb(var(--lime) / 0.75)' }} />
  </g>
)

export function LudoGame({ onExit }: { onExit: () => void }) {
  const { t } = usePrefs()
  const [setup, setSetup] = useState<Setup>(() => makeSetup(2))
  const [tokens, setTokens] = useState(1) // 0 => 2 tokens, 1 => 4 tokens
  const [speed, setSpeed] = useState(1)
  const [game, setGame] = useState<Game | null>(null)

  const perPlayer = tokens === 0 ? 2 : 4
  const delay = BOT_DELAY[speed] ?? 650

  const begin = useCallback(() => {
    rememberNames(setup)
    const colors = setup.count <= 2 ? [0, 2] : setup.count === 3 ? [0, 1, 2] : [0, 1, 2, 3]
    const bots = colors.map((_, seat) => seat >= setup.count || setup.slots[seat].bot)
    setGame({
      colors,
      humans: bots.map((bot) => !bot),
      bots,
      names: colors.map((_, seat) => (seat < setup.count ? seatName(setup.slots[seat], seat, t) : t('games.ai'))),
      pos: colors.map(() => Array.from({ length: perPlayer }, () => -1)),
      turn: 0,
      dice: 1,
      phase: 'roll',
      winner: -1,
      hop: null,
    })
  }, [setup, perPlayer, t])

  const roll = useCallback(() => {
    if (!game || game.phase !== 'roll') return
    playDice()
    setGame({ ...game, phase: 'rolling' })
  }, [game])

  const move = useCallback(
    (token: number) => {
      if (!game || game.phase !== 'move') return
      const { to, hits } = captureAt(game, game.turn, token, game.dice)
      setGame({ ...game, phase: 'hop', hop: { seat: game.turn, token, cur: game.pos[game.turn][token], to, hits } })
    },
    [game],
  )

  const phase = game?.phase
  const turn = game?.turn ?? 0
  const isHuman = game?.humans[turn] ?? false

  // The turn machine: dice, hops, bots and automatic steps run on timers.
  useEffect(() => {
    if (!game || !phase || phase === 'over') return
    let id = 0
    if (phase === 'roll' && !isHuman) {
      id = window.setTimeout(roll, delay)
    } else if (phase === 'rolling') {
      id = window.setTimeout(() => {
        const dice = 1 + Math.floor(Math.random() * 6)
        const rolled = { ...game, dice }
        setGame({ ...rolled, phase: movable(rolled, game.turn, dice).length ? 'move' : 'pass' })
      }, 700)
    } else if (phase === 'pass') {
      id = window.setTimeout(() => setGame({ ...game, phase: 'roll', turn: nextSeat(game, game.turn) }), 1000)
    } else if (phase === 'move') {
      const options = movable(game, turn, game.dice)
      if (!isHuman) id = window.setTimeout(() => move(pickBot(game, turn, options)), delay)
      else if (options.length === 1) id = window.setTimeout(() => move(options[0]), 450)
    } else if (phase === 'hop' && game.hop) {
      const hop = game.hop
      id = window.setTimeout(() => {
        const cur = hop.cur < 0 ? 0 : hop.cur + 1
        if (cur < hop.to) {
          playHover()
          setGame({ ...game, hop: { ...hop, cur } })
          return
        }
        if (hop.hits.length) playBad()
        else playScore()
        const done = settle(game, hop)
        if (done.phase === 'over') playWin()
        setGame(done)
      }, HOP_MS)
    }
    return () => window.clearTimeout(id)
  }, [game, phase, turn, isHuman, delay, roll, move])

  const options = useMemo(() => (game && game.phase === 'move' ? movable(game, game.turn, game.dice) : []), [game])

  if (!game) {
    return (
      <GameSetup title={t('games.ludo')} setup={setup} onChange={setSetup} onStart={begin} note={t('games.ludo_solo')}>
        <OptionRow label={t('games.tokens')} value={tokens} onChange={setTokens} options={[{ value: 0, label: '2' }, { value: 1, label: '4' }]} />
        <OptionRow label={t('games.speed')} value={speed} onChange={setSpeed} options={[t('games.slow'), t('games.normal'), t('games.fast')].map((label, value) => ({ value, label }))} />
      </GameSetup>
    )
  }

  const shownPos = (seat: number, i: number) => (game.hop && game.hop.seat === seat && game.hop.token === i ? game.hop.cur : game.pos[seat][i])
  const pieces = game.pos
    .flatMap((row, seat) => row.map((_, i) => ({ seat, i, p: shownPos(seat, i) })))
    .map((piece) => ({ ...piece, xy: tokenXY(game.colors[piece.seat], piece.i, piece.p) }))
    .sort((a, b) => Number(game.hop?.seat === a.seat && game.hop.token === a.i) - Number(game.hop?.seat === b.seat && game.hop.token === b.i) || a.xy[1] - b.xy[1])

  const turnColor = game.colors[game.turn]
  const hint =
    game.phase === 'pass' ? t('games.no_move') : game.phase === 'move' && isHuman && options.length > 1 ? t('games.pick_token') : game.phase === 'roll' ? '' : t('games.rolled', { n: String(game.dice) })

  return (
    <Stage className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {game.names.map((name, seat) => {
          const home = game.pos[seat].filter((p) => p === FINISH).length
          return (
            <PlayerBadge
              key={seat}
              name={name}
              player={game.colors[seat]}
              bot={game.bots[seat]}
              active={game.turn === seat && game.phase !== 'over'}
              score={`${home}/${perPlayer}`}
              progress={game.pos[seat].reduce((sum, p) => sum + Math.max(0, p), 0) / (perPlayer * FINISH)}
            />
          )
        })}
      </div>

      <div className="relative mx-auto w-full max-w-[460px]">
        <svg viewBox="0 0 15 15" className="w-full rounded-[22px] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]" role="img" aria-label={t('games.ludo')}>
          <TokenDefs prefix={P} />
          {BOARD}
          {game.phase !== 'over' && (
            <rect
              x={YARD[turnColor][0] + 0.08}
              y={YARD[turnColor][1] + 0.08}
              width={5.84}
              height={5.84}
              rx={0.7}
              fill="none"
              stroke="#fff"
              strokeWidth={0.12}
              className="animate-pulse"
              opacity={0.75}
            />
          )}
          {pieces.map(({ seat, i, p, xy }) => {
            const can = game.phase === 'move' && seat === game.turn && game.humans[seat] && options.includes(i)
            const hopping = game.hop?.seat === seat && game.hop.token === i
            return (
              <g
                key={`${seat}-${i}`}
                style={{ transform: `translate(${xy[0]}px, ${xy[1]}px)`, transition: hopping ? `transform ${HOP_MS}ms ease-out` : 'transform 0.5s cubic-bezier(0.34, 1.3, 0.5, 1)', cursor: can ? 'pointer' : 'default' }}
                onClick={can ? () => move(i) : undefined}
                role={can ? 'button' : undefined}
                tabIndex={can ? 0 : undefined}
                aria-label={can ? `${game.names[seat]} ${i + 1}` : undefined}
                onKeyDown={can ? (event) => (event.key === 'Enter' || event.key === ' ') && move(i) : undefined}
              >
                <g key={hopping ? p : 'still'} className={hopping ? 'gx-hop' : undefined}>
                  <Token3D player={game.colors[seat]} r={0.34} prefix={P} glow={can} label={seat + 1} />
                </g>
              </g>
            )
          })}
        </svg>
        {game.phase === 'over' && (
          <ResultOverlay win title={t('games.winner', { name: game.names[game.winner] ?? '' })} onRestart={begin} onChange={() => setGame(null)} />
        )}
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/25 p-3">
        <DiceCube value={game.dice} rolling={game.phase === 'rolling'} />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="size-3 shrink-0 rounded-full" style={{ background: PLAYER_COLORS[turnColor], boxShadow: `0 0 10px ${PLAYER_COLORS[turnColor]}` }} />
            <span className="truncate">{t('games.turn', { name: game.names[game.turn] ?? '' })}</span>
          </p>
          <p className="min-h-4 text-xs text-slate-300">{hint}</p>
          <button type="button" onClick={roll} disabled={game.phase !== 'roll' || !isHuman} className="gx-roll">
            {t('games.roll')}
          </button>
        </div>
      </div>

      <ControlBar onRestart={begin} onChange={() => setGame(null)} onExit={onExit} />
    </Stage>
  )
}
