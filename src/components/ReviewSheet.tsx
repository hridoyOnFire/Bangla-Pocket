import { useEffect, useRef, useState } from 'react'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type Address } from 'viem'
import { CircleCheck, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { useMonthSpend } from '@/hooks/useHistory'
import { useIsContractOn, useNativeBalance, useTokenBalance, useTokenFee } from '@/hooks/useTokens'
import { contactsStore, findContact, hasPaidBefore, logSent, saveContact, sentStore } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { useStore } from '@/lib/store'
import { to6, type Network, type TokenInfo } from '@/lib/networks'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { Amount } from '@/onchain-money'
import { useMonthlyLimit } from './InsightsPanel'
import type { DestinationKind } from './DestinationPicker'
import { Button, CopyButton, Notice, Sheet } from './ui'

export interface ReviewPayment {
  to: Address
  amount: Amount
  note?: string
  label?: string
  network: Network
  token: TokenInfo
  destination: DestinationKind
}

function FullAddress({ address }: { address: string }) {
  const groups = address.slice(2).match(/.{1,4}/g) ?? []
  return (
    <p className="num select-all break-words font-mono text-[13px] leading-6" aria-label={address}>
      <span className="text-muted">0x</span> {groups.join(' ')}
    </p>
  )
}

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        {hint && <p className="text-xs text-muted/80">{hint}</p>}
      </div>
      <div className="num text-right text-sm font-semibold">{children}</div>
    </div>
  )
}

function ReviewBody({ payment, onClose, onDone }: { payment: ReviewPayment; onClose: () => void; onDone: () => void }) {
  const { t } = usePrefs()
  const queryClient = useQueryClient()
  const { address, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()
  const contacts = useStore(contactsStore)
  const sent = useStore(sentStore)
  const { to, amount, note, label, network, token, destination } = payment

  const contact = findContact(contacts, to)
  const firstTime = !contact && !!address && !hasPaidBefore(sent, address, to)
  const { data: isContract } = useIsContractOn(network.chainId, to)
  const feeQuery = useTokenFee(network, token, address, to, amount.raw)
  const balance = useTokenBalance(network.chainId, token, address)
  const gas = useNativeBalance(network, address)

  // Limits and history count every stablecoin as 1 USD in the 6-decimal view.
  const amount6 = Amount.fromRaw(to6(amount.raw, token.decimals), 6)
  const limit = useMonthlyLimit()
  const month = useMonthSpend(address)
  const overLimit = !!limit && month.spent.add(amount6).gt(limit)
  const [limitAck, setLimitAck] = useState(false)
  const [ack, setAck] = useState(false)
  const [exchangeChecks, setExchangeChecks] = useState([false, false, false])
  const [save, setSave] = useState(false)
  const [name, setName] = useState('')
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: network.chainId })
  const recorded = useRef(false)

  const fee = feeQuery.data
  // The fee can be added to the amount only when it is paid in the same coin (USDC on Arc).
  const sameAssetFee = token.symbol === 'USDC' && fee?.asUsdc ? fee.asUsdc : undefined
  const total = sameAssetFee && token.decimals === 6 ? amount.add(sameAssetFee) : amount
  const short = !!balance.amount && total.gt(balance.amount)
  const noGas = !network.feeInUsdc && gas.raw === 0n
  const wrongNetwork = chainId !== network.chainId
  const confirmed = receipt.isSuccess && receipt.data.status === 'success'
  const reverted = receipt.isSuccess && receipt.data.status === 'reverted'
  const rejected = !!error && /user rejected|user denied|rejected the request/i.test(error.message)
  const symbol = token.symbol

  useEffect(() => {
    if (!confirmed || !hash || !address || recorded.current) return
    recorded.current = true
    logSent({ hash, chainId: network.chainId, from: address, to, amountRaw: amount6.raw.toString(), token: token.symbol, note, ts: Date.now() })
    if (save && name.trim()) saveContact(to, name)
    void queryClient.invalidateQueries()
  }, [confirmed, hash, address, to, amount6, network.chainId, token.symbol, note, save, name, queryClient])

  if (confirmed && hash) {
    return (
      <div className="pb-2 text-center">
        <CircleCheck className="mx-auto size-14 text-accent" aria-hidden="true" />
        <h2 className="display mt-3 text-2xl font-bold">{t('review.sent')}</h2>
        <p className="display num mt-1 text-4xl font-bold">
          {fmtUsdc(amount)} <span className="text-lg text-muted">{symbol}</span>
        </p>
        <p className="mt-1 text-sm text-muted">{network.name}</p>
        <div className="card-inner mx-auto mt-3 max-w-sm p-3 text-left">
          <p className="eyebrow">{t('review.txhash')}</p>
          <p className="num mt-1 break-all font-mono text-xs leading-5">{hash}</p>
          <div className="mt-1 flex justify-end">
            <CopyButton value={hash} />
          </div>
        </div>
        <a
          href={buildTxExplorerUrl(network.chainId, hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent"
        >
          {t('common.explorer')} <ExternalLink className="size-4" />
        </a>
        <Button className="mt-4 w-full" onClick={onDone}>
          {t('review.done')}
        </Button>
      </div>
    )
  }

  const busy = isPending || (!!hash && receipt.isLoading)
  const needsAck = firstTime && !ack
  const needsName = firstTime && save && !name.trim()
  const needsExchange = destination === 'exchange' && exchangeChecks.some((v) => !v)
  const blocked = busy || short || noGas || needsAck || needsName || needsExchange || (overLimit && !limitAck)
  const exchangeItems = [
    t('review.ex1', { name: network.name }),
    t('review.ex2', { sym: symbol }),
    t('review.ex3'),
  ]

  return (
    <div>
      <h2 className="display text-2xl font-bold text-balance">{t('review.title')}</h2>
      <p className="display num mt-3 text-5xl font-bold">
        {fmtUsdc(amount)} <span className="text-lg font-semibold text-muted">{symbol}</span>
      </p>

      <div className="card-inner mt-4 p-4">
        <p className="eyebrow">{t('review.to')}</p>
        <div className="mt-1.5">
          <FullAddress address={to} />
        </div>
        {(contact?.name ?? label) && <p className="mt-1 text-sm font-semibold text-accent">{contact?.name ?? label}</p>}
      </div>

      <div className="mt-2 divide-y divide-line/10">
        <Row label={t('review.amount')}>
          {fmtUsdc(amount)} {symbol}
        </Row>
        <Row label={t('review.fee')} hint={t('review.fee_hint')}>
          {feeQuery.isLoading ? (
            <span className="inline-block h-4 w-16 animate-pulse rounded bg-surface2" />
          ) : fee ? (
            fee.text
          ) : (
            <span className="text-muted">{t('review.fee_unavailable')}</span>
          )}
        </Row>
        <Row label={t('review.total')}>
          {fmtUsdc(total)} {symbol}
          {fee && !sameAssetFee ? ` + ${fee.text}` : ''}
        </Row>
        <Row label={t('review.network')}>{network.name}</Row>
        <Row label={t('review.token')}>
          {symbol}
          {token.testToken ? ` (${t('wb.test_token')})` : ''}
        </Row>
        {note && <Row label={t('review.note')}>{note}</Row>}
      </div>
      <p className="num mt-1 break-all font-mono text-[11px] leading-5 text-muted" aria-label={token.address}>
        {t('review.token_contract')}: {token.address}
      </p>

      <div className="mt-3 space-y-2.5">
        <Notice>
          <span className="inline-flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            {t('review.exact')}
          </span>
        </Notice>
        {isContract && <Notice tone="warn">{t('review.contract')}</Notice>}
        {short && <Notice tone="warn">{t('send.err_balance')}</Notice>}
        {noGas && <Notice tone="warn">{t('review.no_gas', { sym: network.nativeSymbol, name: network.name })}</Notice>}
        {destination === 'exchange' && (
          <div className="space-y-1 rounded-2xl border border-coral/40 bg-coral/10 p-3.5">
            <p className="text-sm font-semibold">{t('review.ex_title')}</p>
            <p className="text-sm text-muted text-pretty">{t('send.ex_testnet_warn')}</p>
            {exchangeItems.map((text, i) => (
              <label key={i} className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={exchangeChecks[i] ?? false}
                  onChange={(e) => setExchangeChecks((prev) => prev.map((v, k) => (k === i ? e.target.checked : v)))}
                  className="size-5 shrink-0 accent-[rgb(var(--coral))]"
                />
                <span className="text-pretty">{text}</span>
              </label>
            ))}
          </div>
        )}
        {overLimit && limit && (
          <div className="space-y-1 rounded-2xl border border-coral/40 bg-coral/10 p-3.5">
            <p className="text-sm text-pretty">{t('review.limit_warn', { limit: fmtUsdc(limit) })}</p>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={limitAck} onChange={(e) => setLimitAck(e.target.checked)} className="size-5 accent-[rgb(var(--coral))]" />
              {t('review.limit_check')}
            </label>
          </div>
        )}
        {firstTime && (
          <div className="space-y-3 rounded-2xl border border-coral/40 bg-coral/10 p-3.5">
            <p className="text-sm font-semibold">{t('review.first_title')}</p>
            <p className="text-sm text-muted text-pretty">{t('review.first_body')}</p>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="size-5 accent-[rgb(var(--coral))]" />
              {t('review.first_check')}
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="size-5 accent-[rgb(var(--lime))]" />
              {t('review.save')}
            </label>
            {save && (
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                placeholder={t('common.name')}
                aria-label={t('common.name')}
                className="focus-ring min-h-11 w-full rounded-xl border border-line/10 bg-surface px-3 text-sm outline-none"
              />
            )}
          </div>
        )}
        {(reverted || (error && !rejected)) && <Notice tone="warn">{t('review.failed')}</Notice>}
        {rejected && <Notice>{t('review.rejected')}</Notice>}
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        {wrongNetwork ? (
          <Button className="flex-1" disabled={switching} onClick={() => switchChain({ chainId: network.chainId })}>
            {t('review.switch_to', { name: network.name })}
          </Button>
        ) : (
          <Button
            className="flex-1"
            disabled={blocked}
            onClick={() => {
              reset()
              writeContract({
                address: token.address,
                abi: erc20Abi,
                functionName: 'transfer',
                args: [to, amount.raw],
                chainId: network.chainId,
              })
            }}
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {t('review.wallet')}
              </>
            ) : hash && receipt.isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {t('review.confirming')}
              </>
            ) : (
              t('review.confirm')
            )}
          </Button>
        )}
      </div>
    </div>
  )
}

export function ReviewSheet({
  payment,
  onClose,
  onDone,
}: {
  payment: ReviewPayment | null
  onClose: () => void
  onDone: () => void
}) {
  const { t } = usePrefs()
  return (
    <Sheet open={!!payment} onClose={onClose} title={t('review.title')}>
      {payment && <ReviewBody payment={payment} onClose={onClose} onDone={onDone} />}
    </Sheet>
  )
}
