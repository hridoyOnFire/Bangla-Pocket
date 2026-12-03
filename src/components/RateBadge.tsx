import clsx from 'clsx'
import { RefreshCw } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { useBdtRate } from '@/hooks/useBdtRate'
import { fmtRate } from '@/lib/rate'

/** "1 USDC = ৳125.59 BDT • Live market rate" with a refresh button. `onCard` keeps dark text on the gradient wallet card. */
export function RateBadge({ onCard = false }: { onCard?: boolean }) {
  const { t, lang } = usePrefs()
  const { rate, source, isFetching, refresh } = useBdtRate()
  return (
    <div
      className={clsx(
        'inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pl-3 pr-0.5 text-xs font-bold',
        onCard ? 'bg-[#f59e0b] text-[#2b1100]' : 'border border-sun/40 bg-sun/15 text-ink',
      )}
    >
      <span className="num min-w-0 truncate" aria-live="polite">
        {rate === undefined ? '…' : t('rate.line', { rate: fmtRate(rate, lang) })}
        {' • '}
        <span className={clsx(source === 'fallback' && (onCard ? 'text-[#7c1d00]' : 'text-coral'))}>
          {source === 'fallback' ? t('rate.fallback') : source === 'live' ? t('rate.live') : t('rate.loading')}
        </span>
      </span>
      <button
        onClick={refresh}
        disabled={isFetching}
        aria-label={t('rate.refresh')}
        title={t('rate.refresh')}
        className="focus-ring grid size-9 shrink-0 place-items-center rounded-full hover:bg-black/15 disabled:opacity-60"
      >
        <RefreshCw className={clsx('size-3.5', isFetching && 'animate-spin')} />
      </button>
    </div>
  )
}
