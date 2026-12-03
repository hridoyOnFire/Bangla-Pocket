import { useEffect, useRef, useState } from 'react'
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type Address } from 'viem'
import { CircleCheck, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { batchPayAbi } from '@/abi/batchPay'
import { usePrefs } from '@/i18n/prefs'
import { useMonthSpend } from '@/hooks/useHistory'
import { USDC_ADDRESS, gasToFee, useUsdcBalance } from '@/hooks/useUsdc'
import { logSent, saveContact } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { BATCH_ADDRESS } from '@/lib/batch'
import { buildAddressExplorerUrl, buildTxExplorerUrl } from '@/onchain-facts'
import type { Amount } from '@/onchain-money'
import { useMonthlyLimit } from './InsightsPanel'
import { Button, Notice, Sheet } from './ui'

export interface BatchPayment {
  name: string
  address: Address
  amount: Amount
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <p className="text-sm text-muted">{label}</p>
      <div className="num min-w-0 break-words text-right text-sm font-semibold">{children}</div>
    </div>
  )
}

interface BodyProps {
  payments: BatchPayment[]
  total: Amount
  saveContacts: boolean
  contract: Address
  onClose: () => void
  onDone: () => void
}

function Body({ payments, total, saveContacts, contract, onClose, onDone }: BodyProps) {
  const { t } = usePrefs()
  const queryClient = useQueryClient()
  const { address, chainId } = useAccount()
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { switchChain, isPending: switching } = useSwitchChain()
  const balance = useUsdcBalance(address)
  const limit = useMonthlyLimit()
  const month = useMonthSpend(address)
  const overLimit = !!limit && month.spent.add(total).gt(limit)
  const [limitAck, setLimitAck] = useState(false)

  const recipients = payments.map((p) => p.address)
  const amounts = payments.map((p) => p.amount.raw)

  const allowance = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contract] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!address },
  })
  const needsApprove = allowance.data !== undefined && allowance.data < total.raw

  const approve = useWriteContract()
  const approveReceipt = useWaitForTransactionReceipt({ hash: approve.data, chainId: ARC_CHAIN_ID })
  const send = useWriteContract()
  const sendReceipt = useWaitForTransactionReceipt({ hash: send.data, chainId: ARC_CHAIN_ID })

  const refetchAllowance = allowance.refetch
  useEffect(() => {
    if (approveReceipt.isSuccess) void refetchAllowance()
  }, [approveReceipt.isSuccess, refetchAllowance])

  const fee = useQuery({
    queryKey: ['batch-fee', needsApprove, address, total.raw.toString(), payments.length],
    enabled: !!client && !!address && allowance.data !== undefined,
    staleTime: 10_000,
    retry: 1,
    queryFn: async () => {
      if (!client || !address) throw new Error('missing inputs')
      const gas = needsApprove
        ? await client.estimateContractGas({ account: address, address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [contract, total.raw] })
        : await client.estimateContractGas({ account: address, address: contract, abi: batchPayAbi, functionName: 'batchTransfer', args: [recipients, amounts] })
      return gasToFee(client, gas)
    },
  })

  const sent = sendReceipt.isSuccess && sendReceipt.data.status === 'success'
  const logged = useRef(false)
  useEffect(() => {
    if (!sent || !send.data || !address || logged.current) return
    logged.current = true
    const ts = Date.now()
    payments.forEach((p, i) => {
      logSent({
        hash: send.data,
        chainId: ARC_CHAIN_ID,
        from: address,
        to: p.address,
        amountRaw: p.amount.raw.toString(),
        note: p.name ? `Batch: ${p.name}` : 'Batch',
        logIndex: i,
        ts,
      })
      if (saveContacts && p.name.trim()) saveContact(p.address, p.name)
    })
    void queryClient.invalidateQueries()
  }, [sent, send.data, address, payments, saveContacts, queryClient])

  const short = !!balance.amount && total.gt(balance.amount)
  const wrongNetwork = chainId !== ARC_CHAIN_ID
  const errors = [approve.error, send.error].filter(Boolean)
  const rejected = errors.some((e) => /user rejected|user denied|rejected the request/i.test(e?.message ?? ''))
  const failed =
    (errors.length > 0 && !rejected) ||
    (approveReceipt.isSuccess && approveReceipt.data.status === 'reverted') ||
    (sendReceipt.isSuccess && sendReceipt.data.status === 'reverted')
  const approving = approve.isPending || (!!approve.data && approveReceipt.isLoading)
  const sending = send.isPending || (!!send.data && sendReceipt.isLoading)
  const busy = approving || sending

  if (sent && send.data) {
    return (
      <div className="pb-2 text-center">
        <CircleCheck className="mx-auto size-14 text-accent" aria-hidden="true" />
        <h2 className="display mt-3 text-2xl">{t('batch.sent_ok')}</h2>
        <p className="display num mt-1 text-4xl">
          {fmtUsdc(total)} <span className="text-lg text-muted">USDC</span>
        </p>
        <p className="mt-1 text-sm text-muted">{t('batch.summary_count', { n: String(payments.length) })}</p>
        <a
          href={buildTxExplorerUrl(ARC_CHAIN_ID, send.data)}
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

  return (
    <div>
      <h2 className="display text-2xl text-balance">{t('batch.review_title')}</h2>
      <p className="display num mt-3 text-5xl">
        {fmtUsdc(total)} <span className="text-lg font-semibold text-muted">USDC</span>
      </p>
      <p className="mt-1 text-sm text-muted">{t('batch.summary_count', { n: String(payments.length) })}</p>

      <div className="card-inner mt-4 max-h-56 overflow-y-auto p-3">
        <p className="eyebrow mb-1">{t('batch.recipients')}</p>
        <ul className="divide-y divide-line/10">
          {payments.map((p, i) => (
            <li key={`${p.address}-${i}`} className="py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-semibold">{p.name || `#${i + 1}`}</span>
                <span className="num shrink-0 text-sm font-bold">{fmtUsdc(p.amount)}</span>
              </div>
              <p className="num select-all break-all font-mono text-[11px] text-muted">{p.address}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-2 divide-y divide-line/10">
        <Row label={t('review.fee')}>
          {fee.isLoading ? (
            <span className="inline-block h-4 w-16 animate-pulse rounded bg-surface2" />
          ) : fee.data ? (
            fee.data.isZero() ? '< 0.000001 USDC' : `${fmtUsdc(fee.data)} USDC`
          ) : (
            <span className="text-muted">{t('review.fee_unavailable')}</span>
          )}
        </Row>
        <Row label={t('review.network')}>Arc Testnet</Row>
        <Row label={t('batch.contract')}>
          <a
            href={buildAddressExplorerUrl(ARC_CHAIN_ID, contract)}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-mono text-xs text-accent underline-offset-4 hover:underline"
          >
            {contract}
          </a>
        </Row>
      </div>

      <div className="mt-3 space-y-2.5">
        <Notice>
          <span className="inline-flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            {needsApprove ? t('batch.step_approve', { amount: fmtUsdc(total) }) : `${t('batch.step_send')} ${t('batch.atomic')}`}
          </span>
        </Notice>
        {short && <Notice tone="warn">{t('send.err_balance')}</Notice>}
        {overLimit && limit && (
          <div className="space-y-1 rounded-2xl border border-coral/40 bg-coral/10 p-3.5">
            <p className="text-sm text-pretty">{t('review.limit_warn', { limit: fmtUsdc(limit) })}</p>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={limitAck} onChange={(e) => setLimitAck(e.target.checked)} className="size-5 accent-[rgb(var(--coral))]" />
              {t('review.limit_check')}
            </label>
          </div>
        )}
        {failed && <Notice tone="warn">{t('review.failed')}</Notice>}
        {rejected && <Notice>{t('review.rejected')}</Notice>}
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        {wrongNetwork ? (
          <Button className="flex-1" disabled={switching} onClick={() => switchChain({ chainId: ARC_CHAIN_ID })}>
            {t('wallet.switch')}
          </Button>
        ) : needsApprove ? (
          <Button
            className="flex-1"
            disabled={busy || short || (overLimit && !limitAck)}
            onClick={() => {
              approve.reset()
              approve.writeContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [contract, total.raw], chainId: ARC_CHAIN_ID })
            }}
          >
            {approving ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {approve.isPending ? t('review.wallet') : t('review.confirming')}
              </>
            ) : (
              t('gift.approve_btn')
            )}
          </Button>
        ) : (
          <Button
            className="flex-1"
            disabled={busy || short || allowance.data === undefined || (overLimit && !limitAck)}
            onClick={() => {
              send.reset()
              send.writeContract({ address: contract, abi: batchPayAbi, functionName: 'batchTransfer', args: [recipients, amounts], chainId: ARC_CHAIN_ID })
            }}
          >
            {sending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {send.isPending ? t('review.wallet') : t('review.confirming')}
              </>
            ) : (
              t('batch.send_btn')
            )}
          </Button>
        )}
      </div>
    </div>
  )
}

export function BatchReviewSheet({
  open,
  payments,
  total,
  saveContacts,
  onClose,
  onDone,
}: {
  open: boolean
  payments: BatchPayment[]
  total: Amount
  saveContacts: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { t } = usePrefs()
  return (
    <Sheet open={open} onClose={onClose} title={t('batch.review_title')}>
      {open && BATCH_ADDRESS && (
        <Body payments={payments} total={total} saveContacts={saveContacts} contract={BATCH_ADDRESS} onClose={onClose} onDone={onDone} />
      )}
    </Sheet>
  )
}
