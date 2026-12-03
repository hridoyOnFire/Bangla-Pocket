import { useState } from 'react'
import { useAccount } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { useMonthSpend } from '@/hooks/useHistory'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { contactsStore, findContact, limitStore, setMonthlyLimit, shortAddress } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { useStore } from '@/lib/store'
import { Amount, parseAmount } from '@/onchain-money'
import { Button, Notice } from './ui'

export function useMonthlyLimit(): Amount | undefined {
  const { limitRaw } = useStore(limitStore)
  return limitRaw ? Amount.fromRaw(BigInt(limitRaw), USDC_DECIMALS) : undefined
}

export function LimitBar({ spent, limit }: { spent: Amount; limit: Amount }) {
  const pct = limit.isZero() ? 0 : Number((spent.raw * 1000n) / limit.raw) / 10
  const over = pct >= 100
  const near = pct >= 80
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(pct))}
      className="h-3 w-full overflow-hidden rounded-full bg-surface2"
    >
      <div
        className={`h-full rounded-full ${near ? 'bg-coral' : pct >= 60 ? 'bg-sun' : 'bg-lime'} ${over ? 'opacity-100' : ''}`}
        style={{ width: `${Math.min(100, pct)}%` }}
      />
    </div>
  )
}

export function InsightsPanel() {
  const { t } = usePrefs()
  const { address } = useAccount()
  const month = useMonthSpend(address)
  const limit = useMonthlyLimit()
  const contacts = useStore(contactsStore)
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)

  const save = () => {
    try {
      if ((text.split('.')[1]?.length ?? 0) > USDC_DECIMALS) throw new Error('decimals')
      const amount = parseAmount(ARC_CHAIN_ID, text)
      if (!amount.isPositive()) throw new Error('zero')
      setMonthlyLimit(amount.raw.toString())
      setText('')
      setBad(false)
    } catch {
      setBad(true)
    }
  }

  const left = limit ? limit.sub(month.spent) : undefined
  const maxDay = Math.max(1, ...[...month.byDay.values()].map((v) => Number(v)))
  const days = Array.from({ length: month.daysInMonth }, (_, i) => i + 1)

  return (
    <div className="space-y-3">
      <section className="hero p-5">
        <p className="eyebrow !text-ink/75">{t('insights.spent')}</p>
        <p className="display num mt-1 text-4xl font-bold">
          {month.isLoading ? <span className="inline-block h-10 w-28 animate-pulse rounded-xl bg-surface2" /> : fmtUsdc(month.spent)}{' '}
          <span className="text-base font-semibold text-muted">USDC</span>
        </p>
        {limit && (
          <div className="mt-3 space-y-2">
            <LimitBar spent={month.spent} limit={limit} />
            <p className={`num text-sm font-semibold ${left && left.isNegative() ? 'text-coral' : 'text-muted'}`}>
              {left && left.isNegative()
                ? t('insights.over', { amount: fmtUsdc(left.abs()) })
                : t('insights.left', { amount: fmtUsdc(left as Amount) })}
              <span className="font-normal text-muted"> · {fmtUsdc(limit)} USDC</span>
            </p>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">
          {t('insights.received')}: <span className="num font-semibold text-ink">{fmtUsdc(month.received)} USDC</span>
        </p>
        {month.partial && <p className="mt-1 text-xs text-muted">{t('insights.partial')}</p>}
      </section>

      <section className="card p-5">
        <h2 className="display text-lg font-bold">{t('insights.daily')}</h2>
        {month.spent.isZero() ? (
          <p className="mt-2 text-sm text-muted">{t('insights.none')}</p>
        ) : (
          <div
            role="img"
            aria-label={t('insights.daily')}
            className="mt-3 flex h-28 items-end gap-[3px]"
          >
            {days.map((day) => {
              const value = Number(month.byDay.get(day) ?? 0n)
              return (
                <div key={day} className="flex h-full min-w-0 flex-1 items-end">
                  <div
                    className={`w-full rounded-t-[4px] ${day === month.today ? 'bg-gradient-to-t from-sun to-coral' : 'bg-gradient-to-t from-sky/70 to-lime/70'}`}
                    style={{ height: value ? `${Math.max(6, (value / maxDay) * 100)}%` : '2px', opacity: value ? 1 : 0.25 }}
                  />
                </div>
              )
            })}
          </div>
        )}
        {month.top.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow mb-1">{t('insights.top')}</p>
            <ul className="divide-y divide-line/10">
              {month.top.map((row) => (
                <li key={row.address} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate font-semibold">{findContact(contacts, row.address)?.name ?? shortAddress(row.address)}</span>
                  <span className="num shrink-0 font-semibold">{fmtUsdc(row.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="card p-5">
        <label htmlFor="limit" className="eyebrow">
          {t('insights.limit')}
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="limit"
            inputMode="decimal"
            value={text}
            placeholder={limit ? limit.toString() : t('insights.limit_ph')}
            aria-invalid={bad}
            onChange={(e) => {
              const next = e.target.value.replace(',', '.')
              if (/^\d*\.?\d*$/.test(next)) setText(next)
            }}
            className="focus-ring card-inner num min-h-12 min-w-0 flex-1 px-4 text-base outline-none"
          />
          <Button disabled={!text} onClick={save}>
            {t('insights.set')}
          </Button>
        </div>
        {bad && (
          <p role="alert" className="mt-1 text-xs text-coral">
            {t('send.err_amount')}
          </p>
        )}
        {limit && (
          <Button variant="ghost" className="mt-2 min-h-11 px-2 text-xs text-coral" onClick={() => setMonthlyLimit(null)}>
            {t('insights.clear')}
          </Button>
        )}
        <div className="mt-3">
          <Notice>{t('insights.soft')}</Notice>
        </div>
      </section>
    </div>
  )
}
