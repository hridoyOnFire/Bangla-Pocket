import { useCallback, useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Bot, Undo2 } from 'lucide-react'
import clsx from 'clsx'
import { usePrefs } from '@/i18n/prefs'
import { playBad, playHover, playScore, playWin } from '@/lib/sfx'
import {
  VALUE,
  applyMove,
  bestMove,
  file,
  gameStatus,
  initialState,
  inCheck,
  legalMoves,
  rank,
  type Color,
  type Move,
  type Piece,
  type PieceType,
  type State,
} from './chessEngine'
import { ChessPiece } from './ChessPieces'
import { ControlBar, ResultOverlay, Stage } from './gfx'
import { GameSetup, OptionRow, makeSetup, rememberNames, seatName, type Setup } from './shared'

interface Entry {
  state: State
  move?: Move
  captured?: Piece
}

interface Config {
  humans: [boolean, boolean]
  names: [string, string]
}

const LEVELS = [
  { depth: 1, noise: 120, nodes: 4000 },
  { depth: 2, noise: 20, nodes: 12000 },
  { depth: 3, noise: 0, nodes: 20000 },
]
const AUTO_DELAY = [1100, 650, 300]
const PROMOTION_CHOICES: PieceType[] = ['Q', 'R', 'B', 'N']

/** Light and dark square colours for each board style. Style 0 follows the active app theme. */
const BOARDS = [
  { light: 'color-mix(in srgb, rgb(var(--lime)) 14%, #f3ecd8)', dark: 'color-mix(in srgb, rgb(var(--lime)) 58%, #1a1430)' },
  { light: '#eeeed2', dark: '#769656' },
  { light: '#c9d1e2', dark: '#586786' },
]

function Seat({ name, color, bot, active, captured, lead }: { name: string; color: Color; bot: boolean; active: boolean; captured: Piece[]; lead: number }) {
  const light = color === 'w'
  return (
    <div className={clsx('gx-badge !flex-none', active && 'gx-badge-on')} style={{ '--c': light ? 'rgb(var(--sun))' : 'rgb(var(--lime))' } as CSSProperties}>
      <span
        className="gx-orb"
        style={{ background: light ? 'radial-gradient(circle at 35% 30%, #fff, #f0e5c6 55%, #b8a373)' : 'radial-gradient(circle at 35% 30%, #6b7390, #1f2434 55%, #05070d)' }}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 truncate text-xs font-bold text-white">
          <span className="truncate">{name}</span>
          {bot && <Bot className="size-3.5 shrink-0 text-slate-300" aria-hidden="true" />}
        </span>
        <span className="mt-0.5 flex min-h-5 flex-wrap items-center">
          {captured.map((piece) => (
            <ChessPiece key={piece.id} color={piece.c} type={piece.t} className="-mr-1.5 size-5" />
          ))}
          {lead > 0 && <span className="num ml-2.5 text-[11px] font-bold text-slate-300">+{lead}</span>}
        </span>
      </span>
    </div>
  )
}

export function ChessGame({ onExit }: { onExit: () => void }) {
  const { t } = usePrefs()
  const [setup, setSetup] = useState<Setup>(() => makeSetup(1))
  const [level, setLevel] = useState(1)
  const [speed, setSpeed] = useState(1)
  const [boardStyle, setBoardStyle] = useState(0)
  const [config, setConfig] = useState<Config | null>(null)
  const [hist, setHist] = useState<Entry[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null)
  const [paused, setPaused] = useState(false)
  const [cursor, setCursor] = useState(52)

  const current = hist[hist.length - 1]?.state
  const lastMove = hist[hist.length - 1]?.move
  const legal = useMemo(() => (current ? legalMoves(current) : []), [current])
  const status = useMemo(() => (current ? gameStatus(current, legal) : undefined), [current, legal])
  const over = !!status && status.kind !== 'playing'
  const seat = current?.turn === 'b' ? 1 : 0
  const botTurn = !!config && !config.humans[seat]
  const anyHuman = !!config && (config.humans[0] || config.humans[1])
  const flip = !!config && !config.humans[0] && config.humans[1]
  const style = BOARDS[boardStyle] ?? BOARDS[0]
  const rules = LEVELS[level] ?? LEVELS[1]

  const begin = useCallback(() => {
    rememberNames(setup)
    const seats = setup.slots
    const humans: [boolean, boolean] = setup.count === 1 ? [!seats[0].bot, false] : [!seats[0].bot, !seats[1].bot]
    const names: [string, string] = [seatName(seats[0], 0, t), setup.count === 1 ? t('games.ai') : seatName(seats[1], 1, t)]
    setConfig({ humans, names })
    setHist([{ state: initialState() }])
    setSelected(null)
    setPromo(null)
    setPaused(false)
  }, [setup, t])

  const play = useCallback(
    (move: Move) => {
      if (!current) return
      const applied = applyMove(current, move)
      setHist((h) => [...h, { state: applied.state, move, captured: applied.captured }])
      setSelected(null)
      setPromo(null)
      if (inCheck(applied.state, applied.state.turn)) playBad()
      else if (applied.captured) playScore()
      else playHover()
    },
    [current],
  )

  // Bots think after a short pause so the move animation can finish.
  useEffect(() => {
    if (!config || !current || over || paused || !botTurn) return
    const delay = anyHuman ? 520 : (AUTO_DELAY[speed] ?? 650)
    const id = window.setTimeout(() => {
      const move = bestMove(current, rules.depth, rules.noise, rules.nodes)
      if (move) play(move)
    }, delay)
    return () => window.clearTimeout(id)
  }, [config, current, over, paused, botTurn, anyHuman, speed, rules, play])

  useEffect(() => {
    if (over) playWin()
  }, [over])

  const targets = useMemo(() => new Map(legal.filter((m) => m.from === selected).map((m) => [m.to, m])), [legal, selected])

  const onSquare = (sq: number) => {
    if (!current || over || botTurn || promo) return
    const options = selected === null ? [] : legal.filter((m) => m.from === selected && m.to === sq)
    if (options.length) {
      if (options.some((m) => m.promo)) setPromo({ from: selected as number, to: sq })
      else play(options[0])
      return
    }
    const piece = current.board[sq]
    setSelected(piece && piece.c === current.turn && sq !== selected ? sq : null)
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }
    if (event.key in step) {
      event.preventDefault()
      setCursor((c) => {
        const next = c + step[event.key]
        if ((event.key === 'ArrowLeft' && c % 8 === 0) || (event.key === 'ArrowRight' && c % 8 === 7)) return c
        return next >= 0 && next < 64 ? next : c
      })
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSquare(flip ? 63 - cursor : cursor)
    }
  }

  const undo = () => {
    setHist((h) => {
      if (h.length <= 1 || !config) return h
      let keep = h.length - 1
      const seatBack = h[keep - 1].state.turn === 'b' ? 1 : 0
      if (!config.humans[seatBack] && keep - 1 > 0) keep -= 1
      return h.slice(0, keep)
    })
    setSelected(null)
    setPromo(null)
  }

  const captured = useMemo(() => {
    const byWhite: Piece[] = []
    const byBlack: Piece[] = []
    for (const entry of hist) {
      if (!entry.captured) continue
      ;(entry.captured.c === 'b' ? byWhite : byBlack).push(entry.captured)
    }
    const sort = (list: Piece[]) => list.sort((a, b) => VALUE[b.t] - VALUE[a.t])
    const sum = (list: Piece[]) => list.reduce((total, p) => total + VALUE[p.t], 0)
    const diff = Math.round((sum(byWhite) - sum(byBlack)) / 100)
    return { byWhite: sort(byWhite), byBlack: sort(byBlack), diff }
  }, [hist])

  if (!config || !current || !status) {
    return (
      <GameSetup title={t('games.chess')} setup={setup} onChange={setSetup} onStart={begin} maxPlayers={2} note={t('chess.setup_note')}>
        <OptionRow
          label={t('chess.level')}
          value={level}
          onChange={setLevel}
          options={[t('chess.easy'), t('chess.medium'), t('chess.hard')].map((label, value) => ({ value, label }))}
        />
        <OptionRow
          label={t('chess.board_style')}
          value={boardStyle}
          onChange={setBoardStyle}
          options={[t('chess.style_theme'), t('chess.style_classic'), t('chess.style_slate')].map((label, value) => ({ value, label }))}
        />
        <OptionRow
          label={t('chess.auto_speed')}
          value={speed}
          onChange={setSpeed}
          options={[t('games.slow'), t('games.normal'), t('games.fast')].map((label, value) => ({ value, label }))}
        />
      </GameSetup>
    )
  }

  const turnName = config.names[seat]
  const winnerName = status.kind === 'checkmate' ? config.names[status.winner === 'w' ? 0 : 1] : ''
  const banner =
    status.kind === 'checkmate'
      ? t('chess.checkmate', { name: winnerName })
      : status.kind === 'stalemate'
        ? t('chess.stalemate')
        : status.kind === 'fifty'
          ? t('chess.fifty')
          : status.kind === 'insufficient'
            ? t('chess.insufficient')
            : t('chess.to_move', { name: turnName })
  const checkedKing = status.kind !== 'stalemate' && (inCheck(current, current.turn) ? current.board.findIndex((p) => p?.c === current.turn && p.t === 'K') : -1)

  const cells = Array.from({ length: 64 }, (_, i) => {
    const sq = flip ? 63 - i : i
    const light = (rank(sq) + file(sq)) % 2 === 0
    const target = targets.get(sq)
    const isCapture = !!target && (!!current.board[sq] || target.kind === 'ep')
    return (
      <div
        key={i}
        role="gridcell"
        aria-label={`${'abcdefgh'[file(sq)]}${8 - rank(sq)}`}
        onClick={() => {
          setCursor(i)
          onSquare(sq)
        }}
        className="relative cursor-pointer"
        style={{ background: light ? style.light : style.dark }}
      >
        {lastMove && (lastMove.from === sq || lastMove.to === sq) && <span className="absolute inset-0" style={{ background: 'rgb(var(--sun) / 0.38)' }} />}
        {checkedKing === sq && <span className="absolute inset-0" style={{ background: 'radial-gradient(circle, rgb(var(--coral) / 0.85), transparent 72%)' }} />}
        {selected === sq && <span className="absolute inset-0 ring-[3px] ring-inset" style={{ boxShadow: 'inset 0 0 0 3px rgb(var(--lime))', background: 'rgb(var(--lime) / 0.28)' }} />}
        {target && !isCapture && <span className="absolute left-1/2 top-1/2 size-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: 'rgb(var(--lime) / 0.8)', boxShadow: '0 0 8px rgb(var(--lime) / 0.8)' }} />}
        {target && isCapture && <span className="absolute inset-[6%] rounded-full" style={{ boxShadow: 'inset 0 0 0 3px rgb(var(--coral) / 0.9)' }} />}
        {cursor === i && <span className="pointer-events-none absolute inset-0 outline outline-2 -outline-offset-2 outline-white/70" />}
        {i % 8 === 0 && <span className="pointer-events-none absolute left-0.5 top-0 text-[9px] font-bold opacity-60" style={{ color: light ? '#3a3050' : '#fff' }}>{8 - rank(sq)}</span>}
        {i >= 56 && <span className="pointer-events-none absolute bottom-0 right-0.5 text-[9px] font-bold opacity-60" style={{ color: light ? '#3a3050' : '#fff' }}>{'abcdefgh'[file(sq)]}</span>}
      </div>
    )
  })

  const pieces = current.board.flatMap((piece, sq) => {
    if (!piece) return []
    const f = flip ? 7 - file(sq) : file(sq)
    const r = flip ? 7 - rank(sq) : rank(sq)
    return [
      <div
        key={piece.id}
        className="pointer-events-none absolute left-0 top-0 h-[12.5%] w-[12.5%]"
        style={{ transform: `translate(${f * 100}%, ${r * 100}%)`, transition: 'transform 0.24s cubic-bezier(0.3, 0.8, 0.3, 1)', zIndex: selected === sq ? 3 : 2 }}
      >
        <div className="h-full w-full p-[5%] transition-transform duration-150" style={{ transform: selected === sq ? 'translateY(-8%) scale(1.1)' : 'none', filter: 'drop-shadow(0 3px 2px rgba(0,0,0,0.4))' }}>
          <ChessPiece color={piece.c} type={piece.t} className="h-full w-full" />
        </div>
      </div>,
    ]
  })

  const resultSub =
    status.kind === 'checkmate' ? undefined : status.kind === 'stalemate' ? t('chess.stalemate') : status.kind === 'fifty' ? t('chess.fifty') : t('chess.insufficient')

  return (
    <Stage className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Seat name={config.names[1]} color="b" bot={!config.humans[1]} active={seat === 1 && !over} captured={captured.byBlack} lead={Math.max(0, -captured.diff)} />
        <Seat name={config.names[0]} color="w" bot={!config.humans[0]} active={seat === 0 && !over} captured={captured.byWhite} lead={Math.max(0, captured.diff)} />
      </div>

      <div className="flex min-h-9 items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-1.5" role="status" aria-live="polite">
        <p className="truncate text-sm font-extrabold text-white">{banner}</p>
        {status.kind === 'playing' && status.check && <span className="rounded-full bg-coral px-2 py-0.5 text-[11px] font-extrabold text-white">{t('chess.check')}</span>}
        {botTurn && !over && !paused && <span className="animate-pulse text-xs font-semibold text-slate-300">{t('chess.thinking')}</span>}
      </div>

      <div className="relative mx-auto w-full max-w-[460px]">
        <div
          role="grid"
          tabIndex={0}
          aria-label={t('games.chess')}
          onKeyDown={onKey}
          className="relative grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          style={{ boxShadow: '0 0 0 3px rgb(var(--lime) / 0.55), 0 18px 40px -18px rgb(var(--lime) / 0.8)' }}
        >
          {cells}
          <div className="pointer-events-none absolute inset-0">{pieces}</div>
        </div>

        {promo && current && (
          <div className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-black/60 p-4 backdrop-blur-sm">
            <div className="space-y-3 text-center">
              <p className="text-sm font-extrabold text-white">{t('chess.promote')}</p>
              <div className="flex gap-2">
                {PROMOTION_CHOICES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-label={type}
                    onClick={() => {
                      const move = legal.find((m) => m.from === promo.from && m.to === promo.to && m.promo === type)
                      if (move) play(move)
                    }}
                    className="gx-btn !flex-none size-16 !p-1.5"
                  >
                    <ChessPiece color={current.turn} type={type} className="size-full" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {over && (
          <ResultOverlay
            title={status.kind === 'checkmate' ? t('games.winner', { name: winnerName }) : t('games.draw')}
            sub={resultSub}
            win={status.kind === 'checkmate'}
            onRestart={begin}
            onChange={() => setConfig(null)}
          />
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={undo} disabled={hist.length <= 1 || !anyHuman} className="gx-btn">
          <Undo2 className="size-4" aria-hidden="true" /> {t('chess.undo')}
        </button>
      </div>
      <ControlBar paused={paused} over={over} onPause={anyHuman ? undefined : () => setPaused((p) => !p)} onRestart={begin} onChange={() => setConfig(null)} onExit={onExit} />
    </Stage>
  )
}
