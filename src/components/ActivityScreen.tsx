import { useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { ArrowDownLeft, ArrowUpRight, Download, ExternalLink } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { useHistory } from '@/hooks/useHistory'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { downloadCsv, toCsv } from '@/lib/csv'
import { contactsStore, findContact, shortAddress } from '@/lib/data'
import { fmtDate, fmtUsdc } from '@/lib/format'
import { rawToDecimal } from '@/lib/payment-link'
import { useStore } from '@/lib/store'
import { getNetwork } from '@/lib/networks'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { Amount } from '@/onchain-money'
import { InsightsPanel } from './InsightsPanel'
import { ConnectCard } from './Shell'
import { Button, Notice, Segmented } from './ui'

type View = 'history' | 'insights'
type Filter = 'all' | 'out' | 'in'

export function ActivityScreen() {
  const { t, lang } = usePrefs()
  const { address, isConnected } = useAccount()
  const history = useHistory(address)
  const contacts = useStore(contactsStore)
  const [view, setView] = useState<View>('history')
  const [filter, setFilter] = useState<Filter>('all')

  const rows = useMemo(() => history.items.filter((item) => filter === 'all' || item.dir === filter), [history.items, filter])

  if (!isConnected || !address) return <ConnectCard />

  const exportCsv = () => {
    const csv = toCsv(
      ['Date (UTC)', 'Direction', 'Name', 'Address', 'Amount', 'Token', 'Note', 'TxHash', 'Network'],
      rows.map((item) => [
        new Date(item.ts).toISOString(),
        item.dir === 'out' ? 'Sent' : 'Received',
        findContact(contacts, item.counterparty)?.name ?? '',
        item.counterparty,
        `${item.dir === 'out' ? '-' : ''}${rawToDecimal(item.amountRaw)}`,
        item.token,
        item.note ?? '',
        item.hash,
        getNetwork(item.chainId)?.name ?? String(item.chainId),
      ]),
      [2, 6],
    )
    downloadCsv(`lenden-orbit-activity-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  }

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl font-bold">{t('activity.title')}</h1>
      <Segmented
        label={t('activity.title')}
        value={view}
        onChange={setView}
        options={[
          { value: 'history', label: t('activity.history') },
          { value: 'insights', label: t('activity.insights') },
        ]}
      />

      {view === 'insights' ? (
        <InsightsPanel />
      ) : (
        <section className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(['all', 'out', 'in'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={`focus-ring min-h-10 rounded-full px-3.5 text-xs font-semibold transition ${
                    filter === f ? 'bg-lime text-on-lime' : 'bg-surface2/70 text-muted hover:text-ink'
                  }`}
                >
                  {t(f === 'all' ? 'activity.all' : f === 'out' ? 'activity.sent' : 'activity.received')}
                </button>
              ))}
            </div>
            <Button variant="soft" className="min-h-10 px-3 text-xs" disabled={rows.length === 0} onClick={exportCsv}>
              <Download className="size-4" /> {t('activity.export')}
            </Button>
          </div>

          {history.isError && (
            <div className="mt-3">
              <Notice tone="warn">{t('activity.error')}</Notice>
            </div>
          )}

          {history.isLoading ? (
            <div className="mt-4 space-y-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-2xl bg-surface2/70" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{t('activity.empty')}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line/10">
              {rows.map((item) => {
                const who = findContact(contacts, item.counterparty)?.name ?? shortAddress(item.counterparty)
                const out = item.dir === 'out'
                const Icon = out ? ArrowUpRight : ArrowDownLeft
                return (
                  <li key={`${item.hash}-${item.logIndex}-${item.dir}`} className="flex items-center gap-3 py-3">
                    <span className={`grid size-10 shrink-0 place-items-center rounded-full ${out ? 'tint-coral' : 'tint-sky'}`}>
                      <Icon className={`size-4 ${out ? 'text-coral' : 'text-sky'}`} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{t(out ? 'activity.to' : 'activity.from', { who })}</p>
                      <p className="truncate text-xs text-muted">
                        {item.note ? `${item.note} · ` : ''}
                        {fmtDate(item.ts, lang)}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {getNetwork(item.chainId)?.name ?? item.chainId} · {item.token}
                        {item.local ? ` · ${t('activity.local')}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`num text-sm font-semibold ${out ? '' : 'text-sky'}`}>
                        {out ? '-' : '+'}
                        {fmtUsdc(Amount.fromRaw(item.amountRaw, USDC_DECIMALS))} <span className="text-[10px] font-semibold text-muted">{item.token}</span>
                      </p>
                      <a
                        href={buildTxExplorerUrl(item.chainId, item.hash)}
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
          {history.more && !history.isLoading && (
            <p className="mt-2 text-xs text-muted">{t('activity.partial', { n: String(history.items.length) })}</p>
          )}
        </section>
      )}
    </div>
  )
}
