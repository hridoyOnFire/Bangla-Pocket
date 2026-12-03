import { useEffect, useMemo, useRef, useState } from 'react'
import { useAccount, useReadContract, useReadContracts, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import type { Address } from 'viem'
import { Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { ARC_CHAIN_ID } from '@/config'
import { giftEnvelopesAbi } from '@/abi/giftEnvelopes'
import { usePrefs } from '@/i18n/prefs'
import { USDC_DECIMALS, useUsdcBalance } from '@/hooks/useUsdc'
import { friendsStore, shortAddress } from '@/lib/data'
import { fmtDate, fmtUsdc } from '@/lib/format'
import { DURATIONS, GIFT_ADDRESS, MAX_MESSAGE_BYTES, STATUS, THEMES, byteLength } from '@/lib/gift'
import { useStore } from '@/lib/store'
import { Amount, parseAmount } from '@/onchain-money'
import { AmountField } from './AmountField'
import { GiftReviewSheet, type GiftDraft } from './GiftReviewSheet'
import { RecipientField, useRecipient } from './RecipientField'
import { ConnectCard } from './Shell'
import { Button, Notice } from './ui'

const PAGE = 20

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])
  return now
}

interface Envelope {
  sender: Address
  recipient: Address
  amount: bigint
  expiry: bigint
  theme: number
  status: number
  message: string
}

function EnvelopeRow({ id, env, me, now }: { id: bigint; env: Envelope; me: Address; now: number }) {
  const { t, lang } = usePrefs()
  const queryClient = useQueryClient()
  const friends = useStore(friendsStore)
  const action = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash: action.data, chainId: ARC_CHAIN_ID })
  const refreshed = useRef(false)
  useEffect(() => {
    if (!receipt.isSuccess || refreshed.current) return
    refreshed.current = true
    void queryClient.invalidateQueries()
  }, [receipt.isSuccess, queryClient])

  const theme = THEMES[env.theme] ?? THEMES[0]
  const expiryMs = Number(env.expiry) * 1000
  const expired = now >= expiryMs
  const isRecipient = env.recipient.toLowerCase() === me.toLowerCase()
  const isSender = env.sender.toLowerCase() === me.toLowerCase()
  const other = isRecipient ? env.sender : env.recipient
  const friend = friends.find((f) => f.address?.toLowerCase() === other.toLowerCase())
  const who = friend ? `@${friend.handle}` : shortAddress(other)

  const canClaim = env.status === STATUS.Open && isRecipient && !expired
  const canRefund = env.status === STATUS.Open && isSender && expired
  const statusLabel =
    env.status === STATUS.Claimed
      ? t('gift.status_claimed')
      : env.status === STATUS.Refunded
        ? t('gift.status_refunded')
        : expired
          ? t('gift.status_expired')
          : t('gift.status_open')
  const busy = action.isPending || (!!action.data && receipt.isLoading)

  const run = (functionName: 'claim' | 'refund') => {
    if (!GIFT_ADDRESS) return
    action.reset()
    refreshed.current = false
    action.writeContract({ address: GIFT_ADDRESS, abi: giftEnvelopesAbi, functionName, args: [id], chainId: ARC_CHAIN_ID })
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${theme.gradient} ${theme.text}`}>
          <theme.icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">
            {t(isRecipient ? 'activity.from' : 'activity.to', { who })}
          </p>
          <p className="truncate text-xs text-muted">{env.message || t(theme.label)}</p>
          <p className="text-xs text-muted">
            <span className={clsx('font-semibold', env.status === STATUS.Open && !expired ? 'text-accent' : 'text-muted')}>{statusLabel}</span>
            {env.status === STATUS.Open && ` · ${t('gift.expires', { date: fmtDate(expiryMs, lang) })}`}
          </p>
        </div>
        <p className="num text-sm font-bold">{fmtUsdc(Amount.fromRaw(env.amount, USDC_DECIMALS))}</p>
      </div>
      {(canClaim || canRefund) && (
        <Button className="mt-2 min-h-11 w-full text-xs" disabled={busy} onClick={() => run(canClaim ? 'claim' : 'refund')}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : t(canClaim ? 'gift.claim' : 'gift.refund')}
        </Button>
      )}
      {action.error && !/user rejected|user denied|rejected the request/i.test(action.error.message) && (
        <p role="alert" className="mt-1 text-xs text-coral">
          {t('review.failed')}
        </p>
      )}
    </li>
  )
}

function EnvelopeList({ title, kind, me }: { title: string; kind: 'sent' | 'received'; me: Address }) {
  const { t } = usePrefs()
  const now = useNow()
  const countFn = kind === 'sent' ? 'sentCount' : 'receivedCount'
  const idsFn = kind === 'sent' ? 'sentIds' : 'receivedIds'

  const count = useReadContract({
    address: GIFT_ADDRESS,
    abi: giftEnvelopesAbi,
    functionName: countFn,
    args: [me],
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!GIFT_ADDRESS, refetchInterval: 20_000 },
  })
  const total = count.data ?? 0n
  const offset = total > BigInt(PAGE) ? total - BigInt(PAGE) : 0n
  const ids = useReadContract({
    address: GIFT_ADDRESS,
    abi: giftEnvelopesAbi,
    functionName: idsFn,
    args: [me, offset, BigInt(PAGE)],
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!GIFT_ADDRESS && total > 0n },
  })
  const idList = useMemo(() => [...(ids.data ?? [])].reverse(), [ids.data])
  const envelopes = useReadContracts({
    contracts: idList.map((id) => ({
      address: GIFT_ADDRESS as Address,
      abi: giftEnvelopesAbi,
      functionName: 'getEnvelope' as const,
      args: [id] as const,
      chainId: ARC_CHAIN_ID,
    })),
    query: { enabled: !!GIFT_ADDRESS && idList.length > 0 },
  })

  return (
    <section className="card p-5">
      <h2 className="display text-lg">{title}</h2>
      {count.isLoading ? (
        <div className="mt-3 h-12 animate-pulse rounded-2xl bg-surface2/70" />
      ) : total === 0n ? (
        <p className="mt-2 text-sm text-muted">{t('gift.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line/10">
          {idList.map((id, i) => {
            const result = envelopes.data?.[i]
            if (!result || result.status !== 'success') return null
            return <EnvelopeRow key={id.toString()} id={id} env={result.result} me={me} now={now} />
          })}
        </ul>
      )}
    </section>
  )
}

export function GiftScreen() {
  const { t } = usePrefs()
  const { address, isConnected } = useAccount()
  const { amount: balance } = useUsdcBalance(address)
  const [theme, setTheme] = useState<0 | 1 | 2>(0)
  const [to, setTo] = useState('')
  const [amountText, setAmountText] = useState('')
  const [message, setMessage] = useState('')
  const [days, setDays] = useState<number>(7)
  const [draft, setDraft] = useState<GiftDraft | null>(null)
  const rec = useRecipient(to, address)

  const parsed = useMemo((): { amount?: Amount; error?: string } => {
    if (!amountText) return {}
    if ((amountText.split('.')[1]?.length ?? 0) > USDC_DECIMALS) return { error: t('send.err_decimals') }
    try {
      const amount = parseAmount(ARC_CHAIN_ID, amountText)
      if (!amount.isPositive()) return { error: t('send.err_amount') }
      if (balance && amount.gt(balance)) return { error: t('send.err_balance') }
      return { amount }
    } catch {
      return { error: t('send.err_amount') }
    }
  }, [amountText, balance, t])

  if (!isConnected || !address) return <ConnectCard />
  if (!GIFT_ADDRESS) return <Notice tone="warn">Gift contract is not configured.</Notice>

  const bytes = byteLength(message)
  const tooLong = bytes > MAX_MESSAGE_BYTES
  const ready = !!rec.address && !!parsed.amount && !tooLong

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl">{t('gift.title')}</h1>

      <div role="radiogroup" aria-label={t('gift.title')} className="grid grid-cols-3 gap-2.5">
        {THEMES.map((item) => {
          const active = item.id === theme
          return (
            <button
              key={item.id}
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(item.id)}
              className={clsx(
                'focus-ring flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl bg-gradient-to-br p-3 text-center transition active:scale-[0.97]',
                item.gradient,
                item.text,
                active ? 'scale-[1.03] ring-2 ring-ink shadow-xl' : 'opacity-75 hover:opacity-100',
              )}
            >
              <item.icon className="size-7" aria-hidden="true" />
              <span className="text-xs font-extrabold leading-tight">{t(item.label)}</span>
            </button>
          )
        })}
      </div>

      <section className="card space-y-3 p-4">
        <RecipientField id="gift-to" label={t('gift.to')} value={to} onChange={setTo} rec={rec} />
        <AmountField
          id="gift-amount"
          label={t('gift.amount')}
          value={amountText}
          onChange={setAmountText}
          error={parsed.error}
          balance={balance ? fmtUsdc(balance) : undefined}
        />
        <div className="card-inner p-4">
          <label htmlFor="gift-message" className="eyebrow">
            {t('gift.message')}
          </label>
          <input
            id="gift-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t('gift.message_ph')}
            aria-invalid={tooLong}
            className="mt-1 min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted/50"
          />
          <p className={clsx('num mt-1 text-xs', tooLong ? 'text-coral' : 'text-muted')}>
            {tooLong ? t('gift.err_message') : `${bytes}/${MAX_MESSAGE_BYTES}`}
          </p>
        </div>
        <div>
          <p className="eyebrow mb-2 px-1">{t('gift.expiry')}</p>
          <div className="flex gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                aria-pressed={days === d}
                className={clsx(
                  'focus-ring min-h-11 flex-1 rounded-2xl text-sm font-bold transition',
                  days === d ? 'bg-gradient-to-r from-lime to-sky text-on-lime' : 'bg-surface2/70 text-muted hover:text-ink',
                )}
              >
                {t('gift.days', { n: String(d) })}
              </button>
            ))}
          </div>
        </div>
        <Button
          className="w-full"
          disabled={!ready}
          onClick={() => {
            if (!rec.address || !parsed.amount) return
            setDraft({ to: rec.address, label: rec.label, amount: parsed.amount, theme, message: message.trim(), days })
          }}
        >
          {t('gift.review')}
        </Button>
      </section>

      <GiftReviewSheet
        draft={draft}
        onClose={() => setDraft(null)}
        onDone={() => {
          setDraft(null)
          setTo('')
          setAmountText('')
          setMessage('')
        }}
      />

      <EnvelopeList title={t('gift.received_list')} kind="received" me={address} />
      <EnvelopeList title={t('gift.sent_list')} kind="sent" me={address} />
    </div>
  )
}
