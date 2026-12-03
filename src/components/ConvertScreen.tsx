import { useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { ArrowDownLeft, ArrowUpDown, ArrowUpRight, Fuel, RefreshCw } from 'lucide-react'
import clsx from 'clsx'
import { usePrefs } from '@/i18n/prefs'
import { useBdtRate } from '@/hooks/useBdtRate'
import { useMarketPrices } from '@/hooks/useMarketPrices'
import { useGasPreview } from '@/hooks/useTokens'
import { useUsdcBalance } from '@/hooks/useUsdc'
import { fmtUsdc } from '@/lib/format'
import { NETWORKS, getNetwork } from '@/lib/networks'
import { fmtTaka, usdcToPaisa } from '@/lib/rate'
import { ARC_CHAIN_ID } from '@/config'
import { RateBadge } from './RateBadge'
import { ScreenHeader } from './ScreenHeader'
import { Button, Notice } from './ui'

type Asset = 'USDC' | 'USDT' | 'BNB' | 'BDT'
const ASSETS: Asset[] = ['USDC', 'USDT', 'BNB', 'BDT']

const trim = (value: number, digits = 6): string => {
  const fixed = value.toFixed(digits)
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') || '0' : fixed
}

/** Rounds down so a quote never promises more than the rate gives. */
const floorTo = (value: number, digits: number): number => Math.floor(value * 10 ** digits) / 10 ** digits

function AssetSelect({ value, onChange, label }: { value: Asset; onChange: (asset: Asset) => void; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as Asset)}
      className="focus-ring min-h-10 shrink-0 rounded-full border border-line/10 bg-surface px-3 text-sm font-bold"
    >
      {ASSETS.map((asset) => (
        <option key={asset} value={asset}>
          {asset === 'BDT' ? '৳ BDT' : asset}
        </option>
      ))}
    </select>
  )
}

export function ConvertScreen({
  onBack,
  onSend,
  onRequest,
}: {
  onBack: () => void
  onSend: (usdcAmount: string) => void
  onRequest: (usdcAmount: string) => void
}) {
  const { t, lang } = usePrefs()
  const { address } = useAccount()
  const { amount: balance } = useUsdcBalance(address)
  const { rate: bdtPerUsd, rateMicro } = useBdtRate()
  const prices = useMarketPrices()
  const [from, setFrom] = useState<Asset>('USDC')
  const [to, setTo] = useState<Asset>('BDT')
  const [text, setText] = useState('')
  const [chainId, setChainId] = useState<number>(ARC_CHAIN_ID)
  const network = getNetwork(chainId) ?? NETWORKS[0]
  const gas = useGasPreview(network)

  /** USD value of one unit of each asset. BDT is derived from the live USD to BDT rate. */
  const usdOf = (asset: Asset): number | undefined => (asset === 'BDT' ? (bdtPerUsd ? 1 / bdtPerUsd : undefined) : prices.usd[asset])

  const quote = useMemo(() => {
    const unitFrom = usdOf(from)
    const unitTo = usdOf(to)
    const decimals = from === 'BDT' ? 2 : 6
    if (!text) return {}
    if ((text.split('.')[1]?.length ?? 0) > decimals) return { error: t(from === 'BDT' ? 'convert.err_decimals' : 'send.err_decimals') }
    const amount = Number(text)
    if (!Number.isFinite(amount) || amount <= 0) return { error: t('convert.err_amount') }
    if (!unitFrom || !unitTo) return { unavailable: true }
    const out = (amount * unitFrom) / unitTo
    const unit = unitFrom / unitTo
    return { out, unit, amount }
    // usdOf reads the same values listed here.
  }, [text, from, to, bdtPerUsd, prices.usd.USDC, prices.usd.USDT, prices.usd.BNB, t]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (side: 'from' | 'to', asset: Asset) => {
    if (side === 'from') {
      if (asset === to) setTo(from)
      setFrom(asset)
    } else {
      if (asset === from) setFrom(to)
      setTo(asset)
    }
    setText('')
  }

  const flip = () => {
    setFrom(to)
    setTo(from)
    setText('')
  }

  const fmtOut = (asset: Asset, value: number): string =>
    asset === 'BDT' ? fmtTaka(BigInt(Math.floor(value * 100)), lang) : trim(floorTo(value, 6))

  const worthPaisa = balance && rateMicro ? usdcToPaisa(balance.raw, rateMicro) : undefined
  const max = () => {
    if (from === 'USDC' && balance) setText(balance.toString())
    else if (from === 'BDT' && worthPaisa !== undefined) setText(`${worthPaisa / 100n}.${(worthPaisa % 100n).toString().padStart(2, '0')}`)
  }
  const canMax = from === 'USDC' ? !!balance && !balance.isZero() : from === 'BDT' ? !!worthPaisa && worthPaisa > 0n : false

  // The Send and Request shortcuts work in USDC, so they appear when USDC is on either side.
  const usdcValue = quote.out !== undefined ? (to === 'USDC' ? quote.out : from === 'USDC' ? quote.amount : undefined) : undefined
  const usdcDecimal = usdcValue !== undefined ? trim(floorTo(usdcValue, 6)) : undefined
  const needsLiveCrypto = (from === 'BNB' || to === 'BNB') && prices.usd.BNB === undefined

  return (
    <div className="space-y-3">
      <ScreenHeader title={t('convert.title')} onBack={onBack} />
      <RateBadge />

      <section className="card space-y-2 p-4">
        <div className="card-inner p-4">
          <label htmlFor="convert-in" className="eyebrow">
            {t('convert.from')}
          </label>
          <div className="mt-1 flex items-center gap-3">
            <input
              id="convert-in"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={text}
              aria-invalid={!!quote.error}
              onChange={(e) => {
                const next = e.target.value.replace(',', '.')
                if (/^\d*\.?\d*$/.test(next)) setText(next)
              }}
              className="display num min-w-0 flex-1 bg-transparent text-4xl outline-none placeholder:text-muted/40"
            />
            <AssetSelect value={from} onChange={(a) => pick('from', a)} label={t('convert.from')} />
          </div>
          <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs">
            <span className={quote.error ? 'text-coral' : 'text-muted'} role={quote.error ? 'alert' : undefined}>
              {quote.error ??
                (from === 'USDC' && balance
                  ? `${t('convert.your_usdc')}: ${fmtUsdc(balance)}`
                  : from === 'BDT' && worthPaisa !== undefined
                    ? t('convert.worth', { amount: fmtTaka(worthPaisa, lang) })
                    : '')}
            </span>
            {canMax && (
              <button type="button" onClick={max} className="focus-ring min-h-8 rounded-lg px-2 font-semibold text-accent">
                {t('common.max')}
              </button>
            )}
          </div>
        </div>

        <div className="relative z-10 -my-4 flex justify-center">
          <button
            onClick={flip}
            aria-label={t('convert.flip')}
            title={t('convert.flip')}
            className="focus-ring grid size-12 place-items-center rounded-full border-4 border-bg bg-gradient-to-br from-lime to-sky text-on-lime shadow-lg transition active:scale-90"
          >
            <ArrowUpDown className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="card-inner p-4">
          <p className="eyebrow">{t('convert.to')}</p>
          <div className="mt-1 flex items-center gap-3">
            <output className="display num block min-w-0 flex-1 truncate text-4xl" aria-live="polite">
              {quote.out === undefined ? <span className="text-muted/40">0.00</span> : fmtOut(to, quote.out)}
            </output>
            <AssetSelect value={to} onChange={(a) => pick('to', a)} label={t('convert.to')} />
          </div>
          <div className="mt-2 min-h-6 text-xs text-muted">
            {quote.unit !== undefined && t('convert.rate_line', { from, rate: fmtOut(to, quote.unit), to })}
          </div>
        </div>
      </section>

      {needsLiveCrypto && <Notice tone="warn">{t('convert.prices_off')}</Notice>}

      {usdcDecimal && Number(usdcDecimal) > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={() => onSend(usdcDecimal)}>
            <ArrowUpRight className="size-4" aria-hidden="true" />
            {t('convert.send_btn', { amount: usdcDecimal })}
          </Button>
          <Button variant="soft" onClick={() => onRequest(usdcDecimal)}>
            <ArrowDownLeft className="size-4" aria-hidden="true" />
            {t('convert.request_btn', { amount: usdcDecimal })}
          </Button>
        </div>
      )}

      <section className="card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <Fuel className="size-4 text-sun" aria-hidden="true" /> {t('convert.gas_title')}
          </h2>
          <button
            type="button"
            onClick={prices.refresh}
            aria-label={t('rate.refresh')}
            className="focus-ring grid size-9 place-items-center rounded-full bg-surface2/70"
          >
            <RefreshCw className={clsx('size-4', prices.isFetching && 'animate-spin')} aria-hidden="true" />
          </button>
        </div>
        <div role="radiogroup" aria-label={t('send.network')} className="grid grid-cols-2 gap-2">
          {NETWORKS.map((n) => (
            <button
              key={n.chainId}
              type="button"
              role="radio"
              aria-checked={n.chainId === chainId}
              onClick={() => setChainId(n.chainId)}
              className={clsx(
                'focus-ring min-h-10 rounded-xl border px-3 text-left text-xs font-bold transition',
                n.chainId === chainId ? 'border-lime bg-lime/15' : 'border-line/10 bg-surface2/60 text-muted',
              )}
            >
              {n.name}
            </button>
          ))}
        </div>
        <p className="text-sm text-pretty">
          {gas.isLoading ? (
            <span className="inline-block h-4 w-40 animate-pulse rounded bg-surface2" />
          ) : gas.data ? (
            t('convert.gas_body', { name: network.name, fee: gas.data })
          ) : (
            <span className="text-muted">{t('convert.gas_unavailable')}</span>
          )}
        </p>
      </section>

      <Notice tone="warn">{t('convert.notice')}</Notice>
      <p className="px-1 text-xs text-muted text-pretty">{prices.live ? t('convert.prices_live') : t('convert.prices_assumed')}</p>
    </div>
  )
}
