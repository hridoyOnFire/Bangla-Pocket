import { useId, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { Bot, Pause, Play, RotateCcw, Settings2, Trophy } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { PLAYER_COLORS, darken, lighten } from './colors'

/* ---------- glossy tokens ---------- */

/** Gradient definitions for the glossy tokens. Render once inside every SVG board that uses Token3D. */
export function TokenDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      {PLAYER_COLORS.map((color, i) => (
        <radialGradient key={i} id={`${prefix}-tok-${i}`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor={lighten(color, 0.65)} />
          <stop offset="0.38" stopColor={color} />
          <stop offset="1" stopColor={darken(color, 0.5)} />
        </radialGradient>
      ))}
      <linearGradient id={`${prefix}-shine`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
    </defs>
  )
}

/**
 * A glossy pawn-style "গুটি": ground shadow, rimmed base, shaded body, collar and a domed head with a specular shine.
 * The player number sits on the head so every piece is easy to tell apart.
 */
export function Token3D({ player, r, prefix, glow, label }: { player: number; r: number; prefix: string; glow?: boolean; label?: string | number }) {
  const color = PLAYER_COLORS[player] ?? '#fff'
  const dark = darken(color, 0.55)
  const light = lighten(color, 0.6)
  const fill = `url(#${prefix}-tok-${player})`
  return (
    <g>
      {glow && <ellipse cy={r * 0.5} rx={r * 1.6} ry={r * 0.7} fill="none" stroke={color} strokeWidth={r * 0.16} className="gx-glow" />}
      <g transform={`translate(0 ${r * 0.12})`}>
        <ellipse cx={r * 0.08} cy={r * 0.8} rx={r * 1.02} ry={r * 0.34} fill="rgba(0,0,0,0.5)" />
        <ellipse cy={r * 0.64} rx={r * 0.92} ry={r * 0.3} fill={dark} />
        <ellipse cy={r * 0.52} rx={r * 0.92} ry={r * 0.3} fill={fill} stroke={light} strokeWidth={r * 0.06} />
        <path d={`M${-r * 0.6} ${r * 0.48} C${-r * 0.5} ${r * 0.02} ${-r * 0.3} ${-r * 0.2} 0 ${-r * 0.2} C${r * 0.3} ${-r * 0.2} ${r * 0.5} ${r * 0.02} ${r * 0.6} ${r * 0.48} Z`} fill={fill} stroke={dark} strokeWidth={r * 0.05} />
        <ellipse cy={-r * 0.22} rx={r * 0.5} ry={r * 0.16} fill={fill} stroke={light} strokeWidth={r * 0.05} />
        <circle cy={-r * 0.62} r={r * 0.52} fill={fill} stroke={light} strokeWidth={r * 0.07} />
        <ellipse cx={-r * 0.2} cy={-r * 0.86} rx={r * 0.22} ry={r * 0.12} fill={`url(#${prefix}-shine)`} transform={`rotate(-28 ${-r * 0.2} ${-r * 0.86})`} />
        {label !== undefined && (
          <text y={-r * 0.43} textAnchor="middle" fontSize={r * 0.66} fontWeight={800} fill="#fff" stroke={dark} strokeWidth={r * 0.1} paintOrder="stroke" fontFamily="sans-serif">
            {label}
          </text>
        )}
      </g>
    </g>
  )
}

/* ---------- 3D dice ---------- */

const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const FACE_AT: Record<number, string> = {
  1: 'rotateY(0deg)',
  2: 'rotateY(-90deg)',
  3: 'rotateX(-90deg)',
  4: 'rotateX(90deg)',
  5: 'rotateY(90deg)',
  6: 'rotateY(180deg)',
}

/** A real 3D cube: it tumbles while rolling, settles on the rolled face with a bounce and a number pop. */
export function DiceCube({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <div className={clsx('gx-dice', rolling ? 'gx-dice-bounce' : 'gx-dice-pop')} key={rolling ? 'rolling' : `v${value}`} role="img" aria-label={String(value)}>
      <div className={clsx('gx-cube', rolling && 'gx-cube-roll')} style={rolling ? undefined : { transform: `rotateX(-18deg) rotateY(24deg) ${FACE_AT[value] ?? FACE_AT[1]}` }}>
        {[1, 6, 2, 5, 3, 4].map((face) => (
          <div key={face} className={`gx-face gx-face-${face}`}>
            {PIPS[face]?.map((cell) => (
              <i key={cell} style={{ gridArea: `${Math.floor(cell / 3) + 1} / ${(cell % 3) + 1}` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- HUD ---------- */

export function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="gx-bar" aria-hidden="true">
      <div className="gx-bar-fill" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, background: `linear-gradient(90deg, ${darken(color, 0.15)}, ${lighten(color, 0.35)})` }} />
    </div>
  )
}

/** A player chip: glossy orb, name, optional bot icon, score and progress. The active player glows. */
export function PlayerBadge({
  name,
  player,
  active,
  dim,
  bot,
  score,
  progress,
}: {
  name: string
  player: number
  active?: boolean
  dim?: boolean
  bot?: boolean
  score?: number | string
  progress?: number
}) {
  const color = PLAYER_COLORS[player] ?? '#fff'
  return (
    <div className={clsx('gx-badge', active && 'gx-badge-on', dim && 'opacity-45')} style={{ '--c': color } as CSSProperties}>
      <span className="gx-orb" style={{ background: `radial-gradient(circle at 35% 30%, ${lighten(color, 0.7)}, ${color} 45%, ${darken(color, 0.5)})` }} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 truncate text-xs font-bold text-white">
          <span className="truncate">{name}</span>
          {bot && <Bot className="size-3.5 shrink-0 text-slate-300" aria-hidden="true" />}
        </span>
        {progress !== undefined && <ProgressBar value={progress} color={color} />}
      </span>
      {score !== undefined && (
        <span key={String(score)} className="num gx-score text-base font-extrabold text-white">
          {score}
        </span>
      )}
    </div>
  )
}

/** Dark glass arcade frame with a neon edge that follows the active colour theme. */
export function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('gx-stage', className)}>{children}</div>
}

export function ControlBar({
  paused,
  over,
  onPause,
  onRestart,
  onChange,
  onExit,
}: {
  paused?: boolean
  over?: boolean
  onPause?: () => void
  onRestart: () => void
  onChange: () => void
  onExit: () => void
}) {
  const { t } = usePrefs()
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {onPause && (
          <button type="button" onClick={onPause} disabled={over} className="gx-btn">
            {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            {paused ? t('games.resume') : t('games.pause')}
          </button>
        )}
        <button type="button" onClick={onRestart} className="gx-btn">
          <RotateCcw className="size-4" aria-hidden="true" /> {t('games.restart')}
        </button>
        <button type="button" onClick={onChange} className="gx-btn">
          <Settings2 className="size-4" aria-hidden="true" /> {t('games.change')}
        </button>
      </div>
      <button type="button" onClick={onExit} className="focus-ring min-h-11 w-full text-sm font-semibold text-slate-300 hover:text-white">
        {t('games.back')}
      </button>
    </div>
  )
}

const CONFETTI = ['#E8337F', '#10B981', '#3B82F6', '#F59E0B', '#FFD54A', '#7CFFCB', '#FF7AC6', '#8FD3FF']

/** Result card with a glowing trophy and a light confetti shower (12 pieces). */
export function ResultOverlay({ title, sub, win, onRestart, onChange }: { title: string; sub?: string; win?: boolean; onRestart: () => void; onChange: () => void }) {
  const { t } = usePrefs()
  const uid = useId()
  return (
    <motion.div
      className="absolute inset-0 z-10 grid place-items-center overflow-hidden rounded-[22px] bg-black/60 p-4 text-center backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="status"
    >
      {win &&
        CONFETTI.concat(CONFETTI.slice(0, 4)).map((color, i) => (
          <span
            key={`${uid}${i}`}
            className="gx-confetti"
            style={{ left: `${6 + ((i * 8) % 88)}%`, background: color, animationDelay: `${(i % 6) * 0.18}s`, animationDuration: `${1.8 + (i % 4) * 0.35}s` }}
            aria-hidden="true"
          />
        ))}
      <motion.div initial={{ scale: 0.7, y: 16 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 16 }} className="relative space-y-3">
        <span className="gx-trophy mx-auto grid size-16 place-items-center rounded-full">
          <Trophy className="size-8 text-slate-900" aria-hidden="true" />
        </span>
        <p className="display text-2xl font-extrabold text-white text-balance">{title}</p>
        {sub && <p className="num text-sm text-slate-300">{sub}</p>}
        <div className="flex justify-center gap-2 pt-1">
          <button type="button" onClick={onRestart} className="gx-btn gx-btn-hot !flex-none px-5">
            <RotateCcw className="size-4" aria-hidden="true" /> {t('games.restart')}
          </button>
          <button type="button" onClick={onChange} className="gx-btn !flex-none px-5">
            <Settings2 className="size-4" aria-hidden="true" /> {t('games.change')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

/** A dark glass segmented control used for player counts and custom options. */
export function GxSegmented({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-2xl border border-white/10 bg-black/30 p-1">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={clsx(
              'focus-ring min-h-10 flex-1 rounded-xl px-2 text-sm font-bold transition',
              active ? 'bg-gradient-to-r from-lime to-sky text-on-lime shadow-[0_8px_18px_-10px_rgb(var(--lime))]' : 'text-slate-300 hover:text-white',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
