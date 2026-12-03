import { useState } from 'react'
import { useAccount } from 'wagmi'
import { useWalletPicker } from './WalletPicker'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ExternalLink, FileSpreadsheet, Flag, Gift, Link2, QrCode, ReceiptText, ScanLine, UsersRound, Zap } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import type { DictKey } from '@/i18n/en'
import { useMonthSpend } from '@/hooks/useHistory'
import { useUsdcBalance } from '@/hooks/useUsdc'
import { useBdtRate } from '@/hooks/useBdtRate'
import { Avatar3D } from './Avatar3D'
import { contactsStore, findContact, friendsStore, sentStore, shortAddress } from '@/lib/data'
import { fmtDate, fmtRaw, fmtUsdc } from '@/lib/format'
import { fmtTaka, usdcToPaisa } from '@/lib/rate'
import { useStore } from '@/lib/store'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { LimitBar, useMonthlyLimit } from './InsightsPanel'
import { RateBadge } from './RateBadge'
import { TiltCard } from './TiltCard'
import type { Tab } from './Shell'

const SOON: { icon: typeof Gift; title: DictKey; body: DictKey; tint: string; color: string }[] = [
  { icon: UsersRound, title: 'soon.circles', body: 'soon.circles_d', tint: 'tint-orchid', color: 'text-orchid' },
  { icon: Flag, title: 'soon.milestone', body: 'soon.milestone_d', tint: 'tint-sky', color: 'text-sky' },
]

function WalletCard({ onTab }: { onTab: (tab: Tab) => void }) {
  const { t, lang } = usePrefs()
  const { address, isConnected, isConnecting } = useAccount()
  const picker = useWalletPicker()
  const { amount, isLoading } = useUsdcBalance(address)
  const { rateMicro } = useBdtRate()
  const bdt = amount && rateMicro ? fmtTaka(usdcToPaisa(amount.raw, rateMicro), lang) : undefined

  return (
    <div className="float-card">
    <TiltCard className="orbit-card p-6">
      <svg className="card-deco pointer-events-none absolute -right-14 -top-14 size-72 opacity-40" viewBox="0 0 200 200" fill="none" aria-hidden="true">
        <circle cx="100" cy="100" r="92" stroke="white" strokeOpacity="0.35" strokeDasharray="3 6" />
        <circle cx="100" cy="100" r="64" stroke="white" strokeOpacity="0.5" />
        <ellipse cx="100" cy="100" rx="88" ry="38" transform="rotate(-28 100 100)" stroke="white" strokeOpacity="0.55" />
        <circle cx="160" cy="62" r="6" fill="#f59e0b" />
        <circle cx="160" cy="62" r="14" fill="#f59e0b" fillOpacity="0.25" />
      </svg>
      <div className="relative z-10">
      <p className="text-xs font-bold uppercase tracking-wide opacity-75">{t('card.title')}</p>
      <p className="num mt-0.5 break-all font-mono text-xs font-bold">{isConnected && address ? shortAddress(address) : t('card.none')}</p>
      <p className="mt-5 text-xs font-bold opacity-75">{t('card.balance')}</p>
      <p className="display num mt-1 text-4xl font-black">
        {isConnected && (isLoading || !amount) ? (
          <span className="inline-block h-9 w-28 animate-pulse rounded-lg bg-white/25" />
        ) : (
          <>{isConnected && amount ? fmtUsdc(amount) : '—'}</>
        )}{' '}
        <span className="text-sm font-bold">USDC</span>
      </p>
      {bdt && isConnected && <p className="num mt-1 text-sm font-bold opacity-85">{t('card.bdt', { amount: bdt })}</p>}
      <div className="mt-2">
        <RateBadge onCard />
      </div>
      <div className="mt-6 flex gap-2">
        {isConnected ? (
          <button
            onClick={() => onTab('send')}
            className="focus-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white text-xs font-extrabold text-card-deep shadow-lg transition active:scale-[0.98]"
          >
            <ArrowUpRight className="size-4" aria-hidden="true" /> {t('nav.send')}
          </button>
        ) : (
          <button
            onClick={picker.open}
            className="focus-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white text-xs font-extrabold text-card-deep shadow-lg transition active:scale-[0.98]"
          >
            <Link2 className="size-4" aria-hidden="true" /> {isConnecting ? t('common.connecting') : t('common.connect')}
          </button>
        )}
        <button
          onClick={() => onTab('swap')}
          aria-label={t('home.convert')}
          title={t('home.convert')}
          className="focus-ring inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-white/35 bg-white/15 px-3.5 text-xs font-extrabold text-white transition active:scale-[0.98]"
        >
          <ArrowLeftRight className="size-4" aria-hidden="true" /> {t('home.convert')}
        </button>
        <a
          href="https://faucet.circle.com"
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring inline-flex min-h-12 items-center rounded-2xl bg-[#f59e0b] px-3.5 text-xs font-extrabold text-[#2b1100] transition active:scale-[0.98]"
        >
          {t('card.faucet')}
        </a>
      </div>
      </div>
    </TiltCard>
    </div>
  )
}

export function Home({
  onTab,
  onFriend,
  onFriendRequest,
  onFriendReceive,
}: {
  onTab: (tab: Tab) => void
  onFriend: (handle: string) => void
  onFriendRequest: (name: string) => void
  onFriendReceive: (name: string) => void
}) {
  const { t, lang } = usePrefs()
  const [picked, setPicked] = useState<string>()
  const friends = useStore(friendsStore)
  const { address, isConnected } = useAccount()
  const month = useMonthSpend(address)
  const limit = useMonthlyLimit()
  const sent = useStore(sentStore)
  const contacts = useStore(contactsStore)
  const mine = sent.filter((tx) => address && tx.from.toLowerCase() === address.toLowerCase()).slice(0, 5)

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-3xl p-7 lg:col-span-7">
          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-orchid/30 bg-orchid/15 px-3 py-1 text-xs text-orchid">
            <Zap className="size-3.5" aria-hidden="true" /> {t('hero.badge')}
          </span>
          <h1 className="display text-3xl font-extrabold leading-tight text-balance sm:text-5xl">
            {t('hero.title1')}{' '}
            <span className="block bg-gradient-to-r from-accent via-sky to-orchid bg-clip-text text-transparent">{t('hero.title2')}</span>
          </h1>
          <p className="mt-3 text-sm text-muted text-pretty">{t('hero.desc')}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <button
              onClick={() => onTab('send')}
              className="focus-ring inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-lime to-sky px-5 text-sm font-bold text-on-lime shadow-[0_12px_28px_-14px_rgb(var(--lime)/0.9)] transition active:scale-[0.97]"
            >
              <ArrowUpRight className="size-4" aria-hidden="true" /> {t('cta.send')}
            </button>
            <button
              onClick={() => onTab('gift')}
              className="focus-ring inline-flex min-h-12 items-center gap-2 rounded-2xl bg-sun px-5 text-sm font-bold text-on-sun shadow-[0_12px_28px_-14px_rgb(var(--sun)/0.9)] transition active:scale-[0.97]"
            >
              <Gift className="size-4" aria-hidden="true" /> {t('cta.gift')}
            </button>
            <button
              onClick={() => onTab('request')}
              className="focus-ring inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-orchid to-sky px-5 text-sm font-bold text-on-lime shadow-[0_12px_28px_-14px_rgb(var(--orchid)/0.9)] transition active:scale-[0.97]"
            >
              <ArrowDownLeft className="size-4" aria-hidden="true" /> {t('cta.request')}
            </button>
          </div>
        </div>
        <div className="lg:col-span-5">
          <WalletCard onTab={onTab} />
        </div>
      </section>

      <section className="glass-panel relative overflow-hidden rounded-3xl p-5" aria-label={t('orbit.title')}>
        <svg className="pointer-events-none absolute inset-0 size-full opacity-40" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
          <ellipse cx="200" cy="120" rx="188" ry="74" fill="none" strokeDasharray="3 9" strokeLinecap="round" style={{ stroke: 'rgb(var(--lime) / 0.55)' }} />
          <ellipse cx="200" cy="120" rx="150" ry="50" fill="none" strokeDasharray="2 10" strokeLinecap="round" style={{ stroke: 'rgb(var(--sky) / 0.5)' }} />
          <circle cx="352" cy="92" r="3.5" style={{ fill: 'rgb(var(--sun))' }} />
          <circle cx="58" cy="150" r="3" style={{ fill: 'rgb(var(--orchid))' }} />
        </svg>
        <div className="relative flex items-baseline justify-between gap-3">
          <h2 className="display text-lg">{t('orbit.title')}</h2>
          <p className="text-right text-xs text-muted">{t('orbit.hint')}</p>
        </div>
        <ul className="relative mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {friends.map((friend) => {
            const label = lang === 'bn' ? friend.name : (friend.nameEn ?? friend.name)
            const on = picked === friend.handle
            return (
              <li key={friend.handle}>
                <button
                  onClick={() => setPicked(on ? undefined : friend.handle)}
                  aria-pressed={on}
                  className="focus-ring flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center"
                >
                  <span className="relative">
                    <Avatar3D who={friend.handle} size={60} selected={on} />
                    {!friend.address && (
                      <span
                        className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-sun text-on-sun shadow"
                        title={t('orbit.no_address')}
                        role="img"
                        aria-label={t('orbit.no_address')}
                      >
                        <Link2 className="size-3" aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate text-sm font-bold">{label}</span>
                  <span className="num max-w-full truncate text-[11px] text-muted">@{friend.handle}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {(() => {
          const friend = friends.find((f) => f.handle === picked)
          if (!friend) return null
          const label = lang === 'bn' ? friend.name : (friend.nameEn ?? friend.name)
          return (
            <div className="relative mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-lime/30 bg-lime/10 p-3">
              <Avatar3D who={friend.handle} size={40} selected />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{label}</p>
                <p className="num truncate text-xs text-muted">@{friend.handle}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => onFriend(friend.handle)}
                  className="focus-ring flex min-h-11 items-center gap-1.5 rounded-xl bg-gradient-to-r from-lime to-sky px-3 text-xs font-bold text-on-lime"
                >
                  <ArrowUpRight className="size-4" aria-hidden="true" /> {t('nav.send')}
                </button>
                <button
                  onClick={() => onFriendRequest(label)}
                  className="tint-orchid focus-ring flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                >
                  <ArrowDownLeft className="size-4" aria-hidden="true" /> {t('nav.request')}
                </button>
                <button
                  onClick={() => onFriendReceive(label)}
                  className="tint-sky focus-ring flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                >
                  <QrCode className="size-4" aria-hidden="true" /> {t('nav.receive')}
                </button>
              </div>
            </div>
          )
        })()}
      </section>

      {isConnected && address && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
              <button
                onClick={() => onTab('receive')}
                className="tint-lime focus-ring flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] px-1 text-center text-xs font-bold transition active:scale-[0.98]"
              >
                <QrCode className="size-6 text-accent" aria-hidden="true" />
                {t('home.receive')}
              </button>
              <button
                onClick={() => onTab('scan')}
                className="tint-sky focus-ring flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] px-2 text-center text-xs font-bold transition active:scale-[0.98]"
              >
                <ScanLine className="size-6 text-sky" aria-hidden="true" />
                {t('home.scan')}
              </button>
              <button
                onClick={() => onTab('split')}
                className="tint-sun focus-ring flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] px-2 text-center text-xs font-bold transition active:scale-[0.98]"
              >
                <ReceiptText className="size-6 text-sun" aria-hidden="true" />
                {t('home.split')}
              </button>
              <button
                onClick={() => onTab('batch')}
                className="tint-lime focus-ring flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] px-2 text-center text-xs font-bold transition active:scale-[0.98]"
              >
                <FileSpreadsheet className="size-6 text-accent" aria-hidden="true" />
                {t('home.batch')}
              </button>
              <button
                onClick={() => onTab('swap')}
                className="tint-orchid focus-ring flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] px-1 text-center text-xs font-bold transition active:scale-[0.98]"
              >
                <ArrowLeftRight className="size-6 text-orchid" aria-hidden="true" />
                {t('home.convert')}
              </button>
            </div>

            <section className="card p-5">
              <h2 className="display text-lg">{t('home.recent')}</h2>
              {mine.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{t('home.recent_empty')}</p>
              ) : (
                <ul className="mt-3 divide-y divide-line/10">
                  {mine.map((tx) => {
                    const who = findContact(contacts, tx.to)?.name ?? shortAddress(tx.to)
                    return (
                      <li key={tx.hash} className="flex items-center gap-3 py-3">
                        <span className="tint-coral grid size-10 shrink-0 place-items-center rounded-full">
                          <ArrowUpRight className="size-4 text-coral" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{t('home.sent_to', { who })}</p>
                          <p className="truncate text-xs text-muted">
                            {tx.note ? `${tx.note} · ` : ''}
                            {fmtDate(tx.ts, lang)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="num text-sm font-semibold">
                            -{fmtRaw(tx.amountRaw)} <span className="text-[10px] text-muted">{tx.token ?? 'USDC'}</span>
                          </p>
                          <a
                            href={buildTxExplorerUrl(tx.chainId || ARC_CHAIN_ID, tx.hash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t('common.explorer')}
                            className="inline-flex min-h-6 items-center text-muted hover:text-ink"
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="space-y-3 lg:col-span-5">
            <button
              onClick={() => onTab('activity')}
              className="hero focus-ring block w-full p-5 text-left transition active:scale-[0.99]"
            >
              <p className="eyebrow">{t('home.month')}</p>
              <p className="display num mt-1 text-2xl">{t('home.month_spent', { amount: fmtUsdc(month.spent) })}</p>
              {limit ? (
                <div className="mt-3 space-y-1.5">
                  <LimitBar spent={month.spent} limit={limit} />
                  <p className="num text-xs text-muted">{t('home.month_limit', { limit: fmtUsdc(limit) })}</p>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted">{t('home.month_no_limit')}</p>
              )}
            </button>

            <section aria-label={t('home.next')} className="space-y-3">
              <p className="eyebrow px-1">{t('home.next')}</p>
              {SOON.map(({ icon: Icon, title, body, tint, color }) => (
                <div key={title} className={`${tint} flex items-center gap-3 rounded-[22px] p-4`}>
                  <Icon className={`size-6 shrink-0 ${color}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">{t(title)}</p>
                    <p className="text-xs text-muted text-pretty">{t(body)}</p>
                  </div>
                  <span className="rounded-full bg-surface/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                    {t('common.soon')}
                  </span>
                </div>
              ))}
            </section>
          </div>
        </section>
      )}
    </div>
  )
}
