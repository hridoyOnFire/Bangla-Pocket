import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Gamepad2, X } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import type { DictKey } from '@/i18n/en'
import { PLAYER_COLORS, darken, lighten } from './colors'
import { ChessDefs, ChessPiece } from './ChessPieces'
import { ChessGame } from './ChessGame'
import { CoinDash } from './CoinDash'
import { LudoGame } from './LudoGame'
import { SnakeGame } from './SnakeGame'
import { SnakeLadderGame } from './SnakeLadderGame'

type GameId = 'snake' | 'ludo' | 'snl' | 'coin' | 'chess'

/* ---------- little illustrations for the game cards ---------- */

function ArtFrame({ children, tone }: { children: ReactNode; tone: string }) {
  return (
    <span className="relative grid size-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[22px] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_24px_-12px_rgba(0,0,0,0.8)]" style={{ background: `linear-gradient(145deg, color-mix(in srgb, rgb(var(${tone})) 48%, #0b1020), #070a19)` }}>
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        {children}
      </svg>
    </span>
  )
}

function SnakeArt() {
  return (
    <ArtFrame tone="--lime">
      <path d="M12 46 C 22 20, 34 58, 44 30 S 52 18, 52 24" fill="none" stroke="#065f46" strokeWidth="11" strokeLinecap="round" />
      <path d="M12 46 C 22 20, 34 58, 44 30 S 52 18, 52 24" fill="none" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
      <path d="M12 46 C 22 20, 34 58, 44 30 S 52 18, 52 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" strokeDasharray="0 6" />
      <ellipse cx="52" cy="22" rx="8" ry="6.5" fill="#34d399" />
      <circle cx="50" cy="20" r="2.2" fill="#fff" />
      <circle cx="55" cy="20" r="2.2" fill="#fff" />
      <circle cx="50.6" cy="20.2" r="1" fill="#0b1020" />
      <circle cx="55.6" cy="20.2" r="1" fill="#0b1020" />
      <circle cx="18" cy="14" r="4" fill="#fbbf24" />
    </ArtFrame>
  )
}

function LudoArt() {
  const spots: [number, number, number][] = [[20, 20, 0], [44, 20, 1], [44, 44, 2], [20, 44, 3]]
  return (
    <ArtFrame tone="--sky">
      <defs>
        {PLAYER_COLORS.map((c, i) => (
          <radialGradient key={i} id={`hub-tok-${i}`} cx="0.35" cy="0.3" r="0.85">
            <stop offset="0" stopColor={lighten(c, 0.65)} />
            <stop offset="0.4" stopColor={c} />
            <stop offset="1" stopColor={darken(c, 0.5)} />
          </radialGradient>
        ))}
      </defs>
      {spots.map(([x, y, i]) => (
        <g key={i}>
          <ellipse cx={x + 1} cy={y + 9} rx="9" ry="3" fill="rgba(0,0,0,0.45)" />
          <ellipse cx={x} cy={y + 6} rx="8" ry="3" fill={`url(#hub-tok-${i})`} stroke={lighten(PLAYER_COLORS[i], 0.5)} strokeWidth="0.8" />
          <path d={`M${x - 5} ${y + 5} C${x - 4} ${y} ${x - 2} ${y - 2} ${x} ${y - 2} C${x + 2} ${y - 2} ${x + 4} ${y} ${x + 5} ${y + 5} Z`} fill={`url(#hub-tok-${i})`} />
          <circle cx={x} cy={y - 5} r="4.8" fill={`url(#hub-tok-${i})`} stroke={lighten(PLAYER_COLORS[i], 0.5)} strokeWidth="0.8" />
          <ellipse cx={x - 1.8} cy={y - 7.2} rx="1.9" ry="1" fill="rgba(255,255,255,0.8)" />
        </g>
      ))}
    </ArtFrame>
  )
}

function LadderArt() {
  return (
    <ArtFrame tone="--orchid">
      <g strokeLinecap="round">
        <line x1="16" y1="54" x2="30" y2="10" stroke="#d99a4e" strokeWidth="3" />
        <line x1="26" y1="56" x2="40" y2="12" stroke="#d99a4e" strokeWidth="3" />
        {[0.2, 0.4, 0.6, 0.8].map((f) => (
          <line key={f} x1={16 + 14 * f} y1={54 - 44 * f} x2={26 + 14 * f} y2={56 - 44 * f} stroke="#b9792f" strokeWidth="2.2" />
        ))}
      </g>
      <path d="M52 12 C 40 22, 58 32, 46 44 S 50 54, 54 56" fill="none" stroke="#a855f7" strokeWidth="6" strokeLinecap="round" />
      <circle cx="52" cy="12" r="5" fill="#c084fc" />
      <circle cx="50.5" cy="11" r="1.4" fill="#fff" />
      <circle cx="54" cy="11" r="1.4" fill="#fff" />
    </ArtFrame>
  )
}

function CoinArt() {
  return (
    <ArtFrame tone="--sun">
      <defs>
        <linearGradient id="hub-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.55" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#92400e" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="50" rx="16" ry="4" fill="rgba(0,0,0,0.4)" />
      <ellipse cx="32" cy="30" rx="17" ry="19" fill="url(#hub-coin)" stroke="#92400e" strokeWidth="2" />
      <ellipse cx="32" cy="30" rx="11" ry="13" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2" />
      <path d="M32 21 L34.2 27 L40 27.4 L35.5 31 L37 37 L32 33.8 L27 37 L28.5 31 L24 27.4 L29.8 27 Z" fill="#b45309" />
      <circle cx="50" cy="14" r="3" fill="#10b981" />
      <circle cx="12" cy="18" r="3" fill="#3b82f6" />
    </ArtFrame>
  )
}

function ChessArt() {
  return (
    <span
      className="relative size-[4.5rem] shrink-0 overflow-hidden rounded-[22px] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_24px_-12px_rgba(0,0,0,0.8)]"
      style={{ background: 'repeating-conic-gradient(color-mix(in srgb, rgb(var(--lime)) 16%, #f3ecd8) 0% 25%, color-mix(in srgb, rgb(var(--lime)) 58%, #1a1430) 0% 50%) 0 0 / 50% 50%' }}
      aria-hidden="true"
    >
      <ChessPiece color="b" type="N" className="absolute -right-0.5 -top-0.5 size-10 drop-shadow" />
      <ChessPiece color="w" type="K" className="absolute -bottom-0.5 -left-0.5 size-11 drop-shadow" />
    </span>
  )
}

const GAMES: { id: GameId; title: DictKey; body: DictKey; art: ReactNode; glow: string; players: string }[] = [
  { id: 'chess', title: 'games.chess', body: 'games.chess_d', art: <ChessArt />, glow: 'rgb(var(--accent))', players: '1-2P' },
  { id: 'snake', title: 'games.snake', body: 'games.snake_d', art: <SnakeArt />, glow: 'rgb(var(--lime))', players: '1-4P' },
  { id: 'ludo', title: 'games.ludo', body: 'games.ludo_d', art: <LudoArt />, glow: 'rgb(var(--sky))', players: '1-4P' },
  { id: 'snl', title: 'games.snl', body: 'games.snl_d', art: <LadderArt />, glow: 'rgb(var(--orchid))', players: '1-4P' },
  { id: 'coin', title: 'games.coin', body: 'games.coin_d', art: <CoinArt />, glow: 'rgb(var(--sun))', players: '1-4P' },
]

/** A full-screen games hub with four playable mini-games. Free to play: no money is involved. */
export function GamesHub({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = usePrefs()
  const [game, setGame] = useState<GameId | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const close = () => {
    setGame(null)
    onClose()
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label={t('common.close')} className="no-press absolute inset-0 bg-black/65" onClick={close} />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={t('games.title')}
            className="gx-frame relative flex h-[96dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] sm:h-[90dvh] sm:rounded-[32px]"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 34 }}
          >
            <header className="relative flex items-center gap-3 px-5 pb-3 pt-5">
              <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-lime to-sky text-on-lime shadow-[0_8px_22px_-8px_rgb(var(--lime))]">
                <Gamepad2 className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="display text-xl font-extrabold text-ink">{t('games.title')}</h2>
                <p className="truncate text-xs text-muted">{t('games.hub_hint')}</p>
              </div>
              <button type="button" onClick={close} aria-label={t('common.close')} className="focus-ring grid size-11 place-items-center rounded-xl border border-line/15 bg-surface2/70 text-ink">
                <X className="size-5" aria-hidden="true" />
              </button>
              <span className="gx-frame-line" aria-hidden="true" />
            </header>

            <ChessDefs />
            <div className="flex-1 overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
              {game === null && (
                <ul className="grid gap-3">
                  {GAMES.map((item, index) => (
                    <motion.li key={item.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * index, type: 'spring', stiffness: 320, damping: 24 }}>
                      <button
                        type="button"
                        onClick={() => setGame(item.id)}
                        className="gx-card focus-ring flex w-full items-center gap-4 p-3.5 text-left"
                        style={{ '--g': item.glow } as CSSProperties}
                      >
                        {item.art}
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-extrabold text-ink">{t(item.title)}</span>
                          <span className="mt-0.5 block text-xs text-muted text-pretty">{t(item.body)}</span>
                          <span className="mt-2 flex gap-1.5">
                            <span className="num gx-chip">{item.players}</span>
                            <span className="gx-chip">{t('games.bot')}</span>
                          </span>
                        </span>
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface2/70 text-ink">
                          <ChevronRight className="size-5" aria-hidden="true" />
                        </span>
                      </button>
                    </motion.li>
                  ))}
                </ul>
              )}
              {game === 'snake' && <SnakeGame onExit={() => setGame(null)} />}
              {game === 'ludo' && <LudoGame onExit={() => setGame(null)} />}
              {game === 'snl' && <SnakeLadderGame onExit={() => setGame(null)} />}
              {game === 'coin' && <CoinDash onExit={() => setGame(null)} />}
              {game === 'chess' && <ChessGame onExit={() => setGame(null)} />}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
