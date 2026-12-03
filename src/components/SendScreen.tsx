import { useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { BookUser } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { useTokenBalance } from '@/hooks/useTokens'
import { contactsStore, shortAddress } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { useStore } from '@/lib/store'
import { getNetwork, NETWORKS, tokenOf, type TokenSymbol } from '@/lib/networks'
import { Amount } from '@/onchain-money'
import { AmountField } from './AmountField'
import { DestinationPicker, type DestinationKind } from './DestinationPicker'
import { ReviewSheet, type ReviewPayment } from './ReviewSheet'
import { RecipientField, useRecipient } from './RecipientField'
import { ConnectCard } from './Shell'
import { Button } from './ui'

export interface Prefill {
  to?: string
  amount?: string
  note?: string
  /** True when it came from a shared link or QR code, so the app shows the request banner. */
  shared?: boolean
}

export function SendScreen({ prefill, onSent }: { prefill?: Prefill; onSent: () => void }) {
  const { t } = usePrefs()
  const { address, isConnected } = useAccount()
  const contacts = useStore(contactsStore)
  const [kind, setKind] = useState<DestinationKind>('wallet')
  const [chainId, setChainId] = useState<number>(ARC_CHAIN_ID)
  const [symbol, setSymbol] = useState<TokenSymbol>('USDC')
  const network = getNetwork(chainId) ?? NETWORKS[0]
  // Fall back to USDC when the chosen network has no USDT set up.
  const token = tokenOf(network, symbol) ?? network.usdc
  const { amount: balance } = useTokenBalance(network.chainId, token, address)

  const [to, setTo] = useState(prefill?.to ?? '')
  const [amountText, setAmountText] = useState(prefill?.amount ?? '')
  const [note, setNote] = useState(prefill?.note ?? '')
  const [payment, setPayment] = useState<ReviewPayment | null>(null)

  const rec = useRecipient(to, address)

  const parsed = useMemo((): { amount?: Amount; error?: string } => {
    if (!amountText) return {}
    const decimals = amountText.split('.')[1]?.length ?? 0
    if (decimals > token.decimals) return { error: t('send.err_decimals') }
    try {
      const amount = Amount.parse(amountText, token.decimals)
      if (!amount.isPositive()) return { error: t('send.err_amount') }
      if (balance && amount.gt(balance)) return { error: t('send.err_balance') }
      return { amount }
    } catch {
      return { error: t('send.err_amount') }
    }
  }, [amountText, balance, token.decimals, t])

  if (!isConnected) return <ConnectCard />

  const ready = !!rec.address && !!parsed.amount
  const reset = () => {
    setTo('')
    setAmountText('')
    setNote('')
    setPayment(null)
    onSent()
  }

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl font-bold">{t('send.title')}</h1>

      <section className="card space-y-3 p-4">
        <DestinationPicker
          kind={kind}
          onKind={setKind}
          network={network}
          onNetwork={(id) => {
            setChainId(id)
            if (symbol === 'USDT' && !getNetwork(id)?.usdt) setSymbol('USDC')
          }}
          token={token.symbol}
          onToken={(next) => setSymbol(next === 'USDT' && !network.usdt ? 'USDC' : next)}
        />

        <RecipientField id="send-to" label={t('send.to')} value={to} onChange={setTo} rec={rec} />

        {contacts.length > 0 && (
          <div>
            <p className="eyebrow mb-1.5 flex items-center gap-1.5 px-1">
              <BookUser className="size-3.5" aria-hidden="true" /> {t('send.book')}
            </p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {contacts.map((c) => (
                <button
                  key={c.address}
                  onClick={() => setTo(c.address)}
                  className="focus-ring min-h-11 shrink-0 rounded-full border border-line/10 bg-surface2/70 px-4 text-sm font-semibold hover:bg-surface2"
                >
                  {c.name} <span className="num font-normal text-muted">{shortAddress(c.address)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <AmountField
          id="send-amount"
          label={t('send.amount')}
          value={amountText}
          onChange={setAmountText}
          error={parsed.error}
          symbol={token.symbol}
          balance={balance ? fmtUsdc(balance) : undefined}
          onMax={balance && !balance.isZero() ? () => setAmountText(balance.toString()) : undefined}
        />

        <div className="card-inner p-4">
          <label htmlFor="send-note" className="eyebrow">
            {t('send.note')}
          </label>
          <input
            id="send-note"
            value={note}
            maxLength={80}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('send.note_ph')}
            className="mt-1 min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted/50"
          />
        </div>

        <Button
          className="w-full"
          disabled={!ready}
          onClick={() => {
            if (parsed.amount && rec.address) {
              setPayment({ to: rec.address, amount: parsed.amount, note: note.trim() || undefined, label: rec.label, network, token, destination: kind })
            }
          }}
        >
          {t('send.review')}
        </Button>
      </section>

      <ReviewSheet payment={payment} onClose={() => setPayment(null)} onDone={reset} />
    </div>
  )
}
