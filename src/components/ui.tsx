import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import { Check, Copy, TriangleAlert, Info } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'

const BD_MAP =
  "M12.2 6.9 Q13.0 6.3 14.2 6.7 Q15.4 7.1 15.7 7.6 Q16.1 8.1 16.9 8.5 Q17.7 8.8 18.7 8.3 Q19.6 7.8 19.6 9.2 Q19.6 10.7 20.3 11.9 Q21.1 13.2 23.1 13.3 Q25.1 13.3 26.6 13.4 Q28.2 13.5 29.1 13.8 Q30.0 14.0 30.6 14.5 Q31.2 15.0 30.8 16.2 Q30.3 17.4 29.7 18.1 Q29.1 18.9 28.2 19.0 Q27.2 19.2 26.7 20.3 Q26.3 21.5 26.7 22.9 Q27.2 24.3 28.3 23.8 Q29.3 23.3 30.0 22.3 Q30.8 21.2 31.5 22.5 Q32.2 23.8 32.5 25.9 Q32.9 28.0 32.3 29.6 Q31.7 31.3 31.4 32.6 Q31.1 33.9 31.2 35.5 Q31.3 37.0 30.7 35.6 Q30.0 34.2 29.8 32.6 Q29.6 31.1 29.2 29.8 Q28.9 28.5 27.9 28.0 Q27.0 27.4 25.9 26.9 Q24.8 26.4 24.0 27.3 Q23.2 28.2 22.8 29.1 Q22.5 30.0 21.6 30.3 Q20.8 30.5 20.0 30.4 Q19.2 30.3 18.4 30.2 Q17.7 30.0 17.0 30.4 Q16.3 30.8 16.0 29.9 Q15.6 29.0 15.3 27.6 Q14.9 26.2 15.0 25.2 Q15.0 24.3 14.9 23.1 Q14.7 21.8 14.2 20.9 Q13.7 20.0 13.0 19.0 Q12.3 18.1 11.7 17.4 Q11.1 16.6 11.6 15.4 Q12.1 14.3 12.8 13.8 Q13.5 13.2 13.2 12.3 Q13.0 11.4 12.3 10.7 Q11.6 9.9 11.5 8.7 Q11.3 7.6 12.2 6.9Z"

/** বাংলা Pocket mark: the map of Bangladesh with a green and crimson glow and the brand name, on a tile in the theme colour. */
export function LogoMark({ size = 44 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  const font = "'Hind Siliguri', 'Plus Jakarta Sans', sans-serif"
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" role="img" aria-label="বাংলা Pocket">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'rgb(var(--sky))' }} />
          <stop offset="0.55" style={{ stopColor: 'rgb(var(--lime))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--card-deep))' }} />
        </linearGradient>
        <linearGradient id={`${id}-map`} x1="12" y1="6" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#22c55e" />
          <stop offset="1" stopColor="#0b6b3f" />
        </linearGradient>
        <radialGradient id={`${id}-red`} cx="21" cy="19.5" r="10" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e11d48" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e11d48" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={BD_MAP} />
        </clipPath>
        <filter id={`${id}-blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
      </defs>
      <rect width="44" height="44" rx="12" fill={`url(#${id}-bg)`} />
      <path d={BD_MAP} fill="#22c55e" opacity="0.65" filter={`url(#${id}-blur)`} />
      <path d={BD_MAP} fill={`url(#${id}-map)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <circle cx="21" cy="19.5" r="10" fill={`url(#${id}-red)`} />
      </g>
      <path d={BD_MAP} stroke="#ffffff" strokeOpacity="0.92" strokeWidth="0.8" strokeLinejoin="round" />
      <g textAnchor="middle" fill="#ffffff" stroke="rgba(20,0,10,0.55)" strokeWidth="0.9" strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
        <text x="22" y="22.2" fontFamily={font} fontSize="10" fontWeight="800">
          বাংলা
        </text>
        <text x="22" y="30.2" fontFamily={font} fontSize="6.6" fontWeight="700" letterSpacing="0.2">
          Pocket
        </text>
      </g>
    </svg>
  )
}

export const OrbitMark = LogoMark

type Variant = 'primary' | 'soft' | 'ghost' | 'danger'

const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-r from-lime to-sky text-on-lime shadow-[0_10px_26px_-12px_rgb(var(--lime)/0.85)] hover:brightness-105',
  soft: 'bg-surface2 text-ink hover:bg-surface2/80 border border-line/10',
  ghost: 'text-ink hover:bg-surface2/60',
  danger: 'bg-coral text-white hover:brightness-105',
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={clsx(
        'focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100',
        variants[variant],
        className,
      )}
    />
  )
}

export function Notice({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warn'
  title?: string
  children: ReactNode
}) {
  const warn = tone === 'warn'
  const Icon = warn ? TriangleAlert : Info
  return (
    <div
      role={warn ? 'alert' : 'note'}
      className={clsx(
        'flex gap-3 rounded-2xl border p-3.5 text-sm',
        warn ? 'border-coral/40 bg-coral/10' : 'border-line/10 bg-surface2/60',
      )}
    >
      <Icon className={clsx('mt-0.5 size-4 shrink-0', warn ? 'text-coral' : 'text-muted')} aria-hidden="true" />
      <div className="min-w-0 text-pretty">
        {title && <p className="font-semibold">{title}</p>}
        <div className={clsx(title && 'mt-0.5', 'text-muted')}>{children}</div>
      </div>
    </div>
  )
}

export function CopyButton({ value, label, className }: { value: string; label?: string; className?: string }) {
  const { t } = usePrefs()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setDone(false), 1600)
    return () => clearTimeout(id)
  }, [done])
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard
          ?.writeText(value)
          .then(() => setDone(true))
          .catch(() => undefined)
      }}
      className={clsx(
        'focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-ink transition hover:bg-surface2/70',
        className,
      )}
    >
      {done ? <Check className="size-4 text-accent" /> : <Copy className="size-4" />}
      {done ? t('common.copied') : (label ?? t('common.copy'))}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-2xl bg-surface2/70 p-1">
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
              'focus-ring min-h-10 flex-1 rounded-xl px-3 text-sm font-semibold transition',
              active ? 'bg-lime text-on-lime' : 'text-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // Rendered in a portal so 3D page transitions can never offset the overlay.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button aria-label="Close" className="no-press absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-[32px] border border-line/10 bg-surface"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-line/20" />
            <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">{children}</div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
