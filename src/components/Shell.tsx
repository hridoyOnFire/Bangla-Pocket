import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useWalletPicker } from './WalletPicker'
import { useAccount } from 'wagmi'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, FileSpreadsheet, Gift, History as HistoryIcon, House, Menu, QrCode, UserRound, Wallet } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import type { DictKey } from '@/i18n/en'
import { shortAddress } from '@/lib/data'
import { FeedbackSheet } from './FeedbackSheet'
import { MenuDrawer } from './MenuDrawer'
import { SupportSheet } from './SupportSheet'

// The games load only when someone opens them.
const GamesHub = lazy(() => import('./games/GamesHub').then((m) => ({ default: m.GamesHub })))
import { LogoMark, OrbitMark } from './ui'

export type Tab = 'home' | 'send' | 'request' | 'gift' | 'batch' | 'activity' | 'me' | 'scan' | 'split' | 'swap' | 'receive'

interface NavItem {
  id: Tab
  label: DictKey
  icon: typeof House
  /** Solid fill, tinted chip and icon colour for this destination. */
  fill: string
  /** Text colour on the active pill. */
  on: string
  chip: string
  icon_color: string
}

const TABS: NavItem[] = [
  { id: 'home', label: 'nav.home', icon: House, fill: 'bg-gradient-to-r from-lime to-sky', on: 'text-on-lime', chip: 'tint-lime', icon_color: 'text-accent' },
  { id: 'send', label: 'nav.send', icon: ArrowUpRight, fill: 'bg-sky', on: 'text-on-lime', chip: 'tint-sky', icon_color: 'text-sky' },
  { id: 'receive', label: 'nav.receive', icon: QrCode, fill: 'bg-lime', on: 'text-on-lime', chip: 'tint-lime', icon_color: 'text-accent' },
  { id: 'request', label: 'nav.request', icon: ArrowDownLeft, fill: 'bg-orchid', on: 'text-on-lime', chip: 'tint-orchid', icon_color: 'text-orchid' },
  { id: 'gift', label: 'nav.gift', icon: Gift, fill: 'bg-sun', on: 'text-on-sun', chip: 'tint-sun', icon_color: 'text-sun' },
  { id: 'swap', label: 'nav.swap', icon: ArrowLeftRight, fill: 'bg-orchid', on: 'text-on-lime', chip: 'tint-orchid', icon_color: 'text-orchid' },
  { id: 'batch', label: 'nav.batch', icon: FileSpreadsheet, fill: 'bg-sky', on: 'text-on-lime', chip: 'tint-sky', icon_color: 'text-sky' },
  { id: 'activity', label: 'nav.activity', icon: HistoryIcon, fill: 'bg-lime', on: 'text-on-lime', chip: 'tint-lime', icon_color: 'text-accent' },
  { id: 'me', label: 'nav.me', icon: UserRound, fill: 'bg-orchid', on: 'text-on-lime', chip: 'tint-orchid', icon_color: 'text-orchid' },
]

export function WalletPill() {
  const { t } = usePrefs()
  const { address, isConnected, isConnecting } = useAccount()
  const picker = useWalletPicker()
  return (
    <button
      onClick={picker.open}
      className={clsx(
        'focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-bold transition active:scale-[0.97]',
        isConnected ? 'glass-panel !rounded-xl text-ink' : 'bg-gradient-to-r from-lime to-sky text-on-lime',
      )}
    >
      <Wallet className="size-4" aria-hidden="true" />
      <span className="num">
        {isConnected && address ? (
          shortAddress(address)
        ) : isConnecting ? (
          t('common.connecting')
        ) : (
          <>
            <span className="sm:hidden">{t('common.connect_short')}</span>
            <span className="hidden sm:inline">{t('common.connect')}</span>
          </>
        )}
      </span>
    </button>
  )
}

export function ConnectCard() {
  const { t } = usePrefs()
  const { isConnecting } = useAccount()
  const picker = useWalletPicker()
  return (
    <section className="hero relative overflow-hidden p-6 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-surface/80">
        <OrbitMark size={40} />
      </div>
      <h2 className="display mt-4 text-2xl font-bold text-balance">{t('wallet.title')}</h2>
      <p className="mx-auto mt-2 max-w-[30ch] text-sm text-ink/80 text-pretty">{t('wallet.body')}</p>
      <div className="mt-5 flex justify-center">
        <button
          onClick={picker.open}
          className="focus-ring min-h-12 rounded-2xl bg-gradient-to-r from-lime to-sky px-6 text-sm font-bold text-on-lime shadow-[0_10px_28px_-10px_rgb(var(--lime)/0.8)] transition hover:brightness-105 active:scale-[0.98]"
        >
          {isConnecting ? t('common.connecting') : t('common.connect')}
        </button>
      </div>
    </section>
  )
}

/** The logo answers a tap with a ring pulse and an orbiting shine. */
function LogoButton() {
  const [burst, setBurst] = useState(0)
  return (
    <motion.button
      type="button"
      aria-label="বাংলা Pocket"
      onClick={() => setBurst((n) => n + 1)}
      whileTap={{ scale: 0.88, rotate: -5 }}
      transition={{ type: 'spring', stiffness: 520, damping: 14 }}
      className="no-press focus-ring relative size-11 shrink-0 rounded-xl"
    >
      <span className="grid size-11 place-items-center overflow-hidden rounded-xl shadow-[0_6px_18px_-6px_rgb(var(--lime)/0.7)]">
        <LogoMark size={44} />
      </span>
      {burst > 0 && (
        <span key={burst} aria-hidden="true">
          <span className="logo-pulse" />
          <span className="logo-pulse second" />
          <span className="logo-sweep" />
        </span>
      )}
    </motion.button>
  )
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { t } = usePrefs()
  return (
    <header className="glass-panel flex items-center justify-between gap-3 !rounded-2xl px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <LogoButton />
        <span className="truncate text-base font-extrabold sm:text-lg">
          বাংলা <span className="text-accent">Pocket</span>
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <WalletPill />
        <button
          onClick={onMenu}
          aria-label={t('menu.open')}
          aria-haspopup="dialog"
          className="focus-ring glass-panel grid size-11 place-items-center !rounded-xl hover:brightness-125"
        >
          <Menu className="size-5" />
        </button>
      </div>
    </header>
  )
}

function Backdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute -left-40 -top-40 size-[34rem] [background:radial-gradient(closest-side,rgb(var(--lime)/0.3),transparent)]" />
      <div className="absolute -right-44 top-1/4 size-[34rem] [background:radial-gradient(closest-side,rgb(var(--orchid)/0.24),transparent)]" />
      <div className="absolute -bottom-40 left-1/4 size-[34rem] [background:radial-gradient(closest-side,rgb(var(--sky)/0.2),transparent)]" />
      <div className="orbit-ring absolute left-1/2 top-1/2 hidden size-[660px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-lime/25 shadow-[0_0_90px_-20px_rgb(var(--lime)/0.4),inset_0_0_90px_-35px_rgb(var(--sky)/0.3)] md:block" />
    </div>
  )
}

function BottomNav({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  const { t } = usePrefs()
  const listRef = useRef<HTMLUListElement>(null)

  // Keep the active tab in view: the dock scrolls sideways when it does not fit.
  useEffect(() => {
    const active = listRef.current?.querySelector('[aria-current="page"]')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    active?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [tab])

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-xl justify-center px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
    >
      <ul
        ref={listRef}
        className="glass-panel flex w-max max-w-full items-center gap-1 overflow-x-auto !rounded-full p-1.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.6)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map(({ id, label, icon: Icon, fill, on, icon_color }) => {
          const active = id === tab
          return (
            <li key={id} className="shrink-0">
              <button
                onClick={() => onTab(id)}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'focus-ring relative flex min-h-12 items-center justify-center gap-1.5 rounded-full text-sm font-bold transition',
                  active ? `px-4 ${on}` : 'w-12 text-muted hover:text-ink',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className={clsx('absolute inset-0 rounded-full', fill)}
                    transition={{ type: 'spring', stiffness: 380, damping: 20, mass: 0.8 }}
                  />
                )}
                <motion.span
                  key={active ? 'on' : 'off'}
                  initial={active ? { scale: 0.55, rotate: -22 } : false}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 11 }}
                  className="relative inline-flex"
                >
                  <Icon className={clsx('size-5', !active && icon_color)} aria-hidden="true" />
                </motion.span>
                {active && <span className="relative whitespace-nowrap">{t(label)}</span>}
                {!active && <span className="sr-only">{t(label)}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function Shell({ tab, onTab, children }: { tab: Tab; onTab: (tab: Tab) => void; children: ReactNode }) {
  const { t } = usePrefs()
  const [menuOpen, setMenuOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [gamesOpen, setGamesOpen] = useState(false)
  return (
    <div className="relative min-h-dvh pb-28">
      <Backdrop />
      <div className="mx-auto max-w-5xl px-4 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <div className="flex min-h-11 items-center gap-2 pr-36 sm:pr-40">
          <span className="rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-sun">
            {t('testnet.badge')}
          </span>
          <p className="text-[11px] leading-tight text-muted">{t('testnet.banner')}</p>
        </div>
        <Header onMenu={() => setMenuOpen(true)} />
        <main className={clsx('mt-6', tab !== 'home' && 'mx-auto max-w-xl')}>{children}</main>
      </div>
      <BottomNav tab={tab} onTab={onTab} />
      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onFeedback={() => {
          setMenuOpen(false)
          setFeedbackOpen(true)
        }}
        onSupport={() => {
          setMenuOpen(false)
          setSupportOpen(true)
        }}
        onGames={() => {
          setMenuOpen(false)
          setGamesOpen(true)
        }}
      />
      {gamesOpen && (
        <Suspense fallback={null}>
          <GamesHub open={gamesOpen} onClose={() => setGamesOpen(false)} />
        </Suspense>
      )}
      <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <SupportSheet open={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  )
}
