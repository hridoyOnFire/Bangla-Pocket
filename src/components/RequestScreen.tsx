import { useEffect, useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { Share2, Trash2 } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { addRequest, removeRequest, requestsStore, type SavedRequest } from '@/lib/data'
import { fmtDate, fmtRaw } from '@/lib/format'
import { getShareBase } from '@/lib/share'
import { useStore } from '@/lib/store'
import { parseAmount } from '@/onchain-money'
import { AmountField } from './AmountField'
import { QrTile } from './QrTile'
import { ConnectCard } from './Shell'
import { Button, CopyButton } from './ui'

function requestLink(base: string, request: SavedRequest): string {
  const params = new URLSearchParams({ to: request.to })
  if (request.amountRaw) {
    const whole = BigInt(request.amountRaw)
    const unit = 10n ** BigInt(USDC_DECIMALS)
    const fraction = (whole % unit).toString().padStart(USDC_DECIMALS, '0').replace(/0+$/, '')
    params.set('amount', fraction ? `${whole / unit}.${fraction}` : `${whole / unit}`)
  }
  if (request.note) params.set('note', request.note)
  return `${base}/pay?${params.toString()}`
}

export function RequestScreen({ prefillAmount, prefillNote }: { prefillAmount?: string; prefillNote?: string }) {
  const { t, lang } = usePrefs()
  const { address, isConnected } = useAccount()
  const saved = useStore(requestsStore)
  const [amountText, setAmountText] = useState(prefillAmount ?? '')
  const [note, setNote] = useState(prefillNote ?? '')
  const [activeId, setActiveId] = useState<string>()
  const [base, setBase] = useState<string>()

  useEffect(() => {
    let live = true
    void getShareBase().then((url) => live && setBase(url))
    return () => {
      live = false
    }
  }, [])

  const mine = useMemo(
    () => saved.filter((r) => address && r.to.toLowerCase() === address.toLowerCase()),
    [saved, address],
  )
  const active = mine.find((r) => r.id === activeId) ?? undefined

  const amountError = useMemo(() => {
    if (!amountText) return undefined
    if ((amountText.split('.')[1]?.length ?? 0) > USDC_DECIMALS) return t('send.err_decimals')
    try {
      return parseAmount(ARC_CHAIN_ID, amountText).isPositive() ? undefined : t('send.err_amount')
    } catch {
      return t('send.err_amount')
    }
  }, [amountText, t])

  if (!isConnected || !address) return <ConnectCard />

  const create = () => {
    const request: SavedRequest = {
      id: crypto.randomUUID().slice(0, 8),
      to: address,
      amountRaw: amountText ? parseAmount(ARC_CHAIN_ID, amountText).raw.toString() : undefined,
      note: note.trim() || undefined,
      ts: Date.now(),
    }
    addRequest(request)
    setActiveId(request.id)
  }

  const link = active && base ? requestLink(base, active) : undefined

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl font-bold">{t('request.title')}</h1>

      <section className="card space-y-3 p-4">
        <AmountField
          id="req-amount"
          label={`${t('request.amount')} (${t('common.optional')})`}
          value={amountText}
          onChange={setAmountText}
          error={amountError}
        />
        <div className="card-inner p-4">
          <label htmlFor="req-note" className="eyebrow">
            {t('request.note')}
          </label>
          <input
            id="req-note"
            value={note}
            maxLength={80}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('request.note_ph')}
            className="mt-1 min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted/50"
          />
        </div>
        <Button className="w-full" disabled={!!amountError} onClick={create}>
          {t('request.create')}
        </Button>
      </section>

      {active && link && (
        <section className="card space-y-3 p-5 text-center">
          <p className="eyebrow">{t('request.link')}</p>
          <p className="display num text-3xl font-bold">
            {active.amountRaw ? `${fmtRaw(active.amountRaw)} USDC` : t('request.any')}
          </p>
          {active.note && <p className="text-sm text-muted">{active.note}</p>}
          <QrTile value={link} label={t('request.link')} />
          <p className="text-xs text-muted">{t('request.qr')}</p>
          <p className="card-inner num break-all p-3 text-left font-mono text-xs">{link}</p>
          <div className="flex justify-center gap-2">
            <CopyButton value={link} label={t('request.copy')} className="bg-surface2" />
            {typeof navigator.share === 'function' && (
              <Button
                variant="soft"
                className="min-h-11 text-xs"
                onClick={() => {
                  void navigator.share({ url: link, title: 'বাংলা Pocket' }).catch(() => undefined)
                }}
              >
                <Share2 className="size-4" /> {t('request.share')}
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="card p-5">
        <h2 className="display text-lg font-bold">{t('request.saved')}</h2>
        {mine.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t('request.empty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line/10">
            {mine.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <button onClick={() => setActiveId(r.id)} className="focus-ring min-h-14 min-w-0 flex-1 rounded-xl text-left">
                  <p className="num text-sm font-semibold">{r.amountRaw ? `${fmtRaw(r.amountRaw)} USDC` : t('request.any')}</p>
                  <p className="truncate text-xs text-muted">{r.note ? `${r.note} · ` : ''}{fmtDate(r.ts, lang)}</p>
                </button>
                <button
                  onClick={() => {
                    removeRequest(r.id)
                    if (r.id === activeId) setActiveId(undefined)
                  }}
                  aria-label={t('common.remove')}
                  className="focus-ring grid size-11 place-items-center rounded-full text-muted hover:text-coral"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
