import { useEffect, useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { getAddress, isAddress } from 'viem'
import { Minus, Plus, QrCode, Share2 } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { fmtUsdc } from '@/lib/format'
import { buildPaymentLink, rawToDecimal, type PaymentTarget } from '@/lib/payment-link'
import { getShareBase } from '@/lib/share'
import { Amount, parseAmount } from '@/onchain-money'
import { AmountField } from './AmountField'
import { QrTile } from './QrTile'
import { ScreenHeader } from './ScreenHeader'
import { ConnectCard } from './Shell'
import { Button, CopyButton, Notice, Segmented } from './ui'

type Mode = 'collect' | 'pay'
const MIN_PEOPLE = 2
const MAX_PEOPLE = 20

export function SplitScreen({ onBack, onPay }: { onBack: () => void; onPay: (target: PaymentTarget) => void }) {
  const { t } = usePrefs()
  const { address, isConnected } = useAccount()
  const [mode, setMode] = useState<Mode>('collect')
  const [totalText, setTotalText] = useState('')
  const [people, setPeople] = useState(3)
  const [names, setNames] = useState<Record<number, string>>({})
  const [note, setNote] = useState('')
  const [payer, setPayer] = useState('')
  const [openQr, setOpenQr] = useState<number>()
  const [base, setBase] = useState<string>()

  useEffect(() => {
    let live = true
    void getShareBase().then((url) => live && setBase(url))
    return () => {
      live = false
    }
  }, [])

  const split = useMemo(() => {
    if ((totalText.split('.')[1]?.length ?? 0) > USDC_DECIMALS) return { error: t('send.err_decimals') }
    if (!totalText) return {}
    try {
      const total = parseAmount(ARC_CHAIN_ID, totalText)
      if (!total.isPositive()) return { error: t('send.err_amount') }
      const { quotient, remainder } = total.divmod(BigInt(people))
      if (quotient.isZero()) return { error: t('send.err_amount') }
      return { total, share: quotient, dust: remainder }
    } catch {
      return { error: t('send.err_amount') }
    }
  }, [totalText, people, t])

  if (!isConnected || !address) return <ConnectCard />

  const friends = Array.from({ length: people - 1 }, (_, i) => i + 1)
  const friendName = (i: number) => names[i]?.trim() || t('split.friend', { n: String(i) })
  const cleanNote = note.trim() || undefined
  const mine: Amount | undefined = split.share && split.dust ? split.share.add(split.dust) : undefined
  const payerOk = isAddress(payer.trim())

  return (
    <div className="space-y-3">
      <ScreenHeader title={t('split.title')} onBack={onBack} />
      <Segmented
        label={t('split.title')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'collect', label: t('split.mode_collect') },
          { value: 'pay', label: t('split.mode_pay') },
        ]}
      />

      <section className="card space-y-3 p-4">
        <AmountField id="split-total" label={t('split.total')} value={totalText} onChange={setTotalText} error={split.error} />

        <div className="card-inner flex items-center justify-between gap-3 p-4">
          <span className="text-sm font-semibold">{t('split.people')}</span>
          <div className="flex items-center gap-2">
            <button
              aria-label="-"
              disabled={people <= MIN_PEOPLE}
              onClick={() => setPeople((p) => p - 1)}
              className="focus-ring grid size-11 place-items-center rounded-full bg-surface disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <span className="display num w-8 text-center text-2xl font-bold" aria-live="polite">
              {people}
            </span>
            <button
              aria-label="+"
              disabled={people >= MAX_PEOPLE}
              onClick={() => setPeople((p) => p + 1)}
              className="focus-ring grid size-11 place-items-center rounded-full bg-surface disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>

        <div className="card-inner p-4">
          <label htmlFor="split-note" className="eyebrow">
            {t('split.note')}
          </label>
          <input
            id="split-note"
            value={note}
            maxLength={60}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('split.note_ph')}
            className="mt-1 min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted/50"
          />
        </div>

        {split.share && (
          <div className="rounded-2xl bg-lime p-4 text-on-lime">
            <p className="text-xs font-semibold opacity-80">{t('split.each')}</p>
            <p className="display num text-3xl font-bold">{fmtUsdc(split.share)} USDC</p>
            {mode === 'collect' && mine && split.dust && !split.dust.isZero() && (
              <p className="num mt-1 text-xs font-semibold opacity-80">
                {t('split.yours')}: {fmtUsdc(mine)} USDC. {t('split.dust', { amount: fmtUsdc(split.dust) })}
              </p>
            )}
          </div>
        )}
      </section>

      {mode === 'pay' ? (
        <section className="card space-y-3 p-4">
          <div className="card-inner p-4">
            <label htmlFor="split-payer" className="eyebrow">
              {t('split.payer')}
            </label>
            <input
              id="split-payer"
              value={payer}
              onChange={(e) => setPayer(e.target.value)}
              placeholder="0x…"
              autoCapitalize="off"
              spellCheck={false}
              className="num mt-1 min-h-11 w-full bg-transparent font-mono text-sm outline-none placeholder:text-muted/40"
            />
          </div>
          <Button
            className="w-full"
            disabled={!split.share || !payerOk}
            onClick={() => {
              if (!split.share) return
              onPay({ to: getAddress(payer.trim()), amount: rawToDecimal(split.share.raw), note: cleanNote })
            }}
          >
            {t('split.pay_btn')}
          </Button>
        </section>
      ) : (
        split.share && (
          <section className="card p-4">
            <h2 className="display text-lg font-bold">{t('split.links')}</h2>
            <p className="mb-1 text-xs text-muted">{t('split.collect_hint')}</p>
            <ul className="divide-y divide-line/10">
              {friends.map((i) => {
                const label = cleanNote ? `${cleanNote} - ${friendName(i)}` : friendName(i)
                const link = base ? buildPaymentLink(base, address, rawToDecimal(split.share.raw), label.slice(0, 80)) : undefined
                return (
                  <li key={i} className="py-3">
                    <div className="flex items-center gap-2">
                      <input
                        value={names[i] ?? ''}
                        onChange={(e) => setNames((n) => ({ ...n, [i]: e.target.value.slice(0, 24) }))}
                        placeholder={t('split.friend', { n: String(i) })}
                        aria-label={t('split.name_ph')}
                        className="focus-ring card-inner min-h-11 min-w-0 flex-1 px-3 text-sm outline-none"
                      />
                      <span className="num shrink-0 text-sm font-semibold">{fmtUsdc(split.share)}</span>
                    </div>
                    {link && (
                      <div className="mt-1 flex items-center gap-1">
                        <CopyButton value={link} label={t('request.copy')} />
                        {typeof navigator.share === 'function' && (
                          <button
                            onClick={() => void navigator.share({ url: link, title: 'বাংলা Pocket', text: label }).catch(() => undefined)}
                            className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold hover:bg-surface2/70"
                          >
                            <Share2 className="size-4" /> {t('common.share')}
                          </button>
                        )}
                        <button
                          onClick={() => setOpenQr(openQr === i ? undefined : i)}
                          aria-expanded={openQr === i}
                          aria-label="QR"
                          className="focus-ring ml-auto grid size-11 place-items-center rounded-xl hover:bg-surface2/70"
                        >
                          <QrCode className="size-4" />
                        </button>
                      </div>
                    )}
                    {link && openQr === i && (
                      <div className="mt-2">
                        <QrTile value={link} size={176} label={`QR ${friendName(i)}`} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="mt-2">
              <Notice>{t('request.to_you')}</Notice>
            </div>
          </section>
        )
      )}
    </div>
  )
}
