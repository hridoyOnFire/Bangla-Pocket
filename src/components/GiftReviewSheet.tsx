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
import { giftEnvelopesAbi } from '@/abi/giftEnvelopes'
import { usePrefs } from '@/i18n/prefs'
import { USDC_ADDRESS, gasToFee, useUsdcBalance } from '@/hooks/useUsdc'
import { fmtDate, fmtUsdc } from '@/lib/format'
import { GIFT_ADDRESS, THEMES } from '@/lib/gift'
import { buildAddressExplorerUrl, buildTxExplorerUrl } from '@/onchain-facts'
import type { Amount } from '@/onchain-money'
import { Button, Notice, Sheet } from './ui'

export interface GiftDraft {
  to: Address
  label?: string
  amount: Amount
  theme: 0 | 1 | 2
  message: string
  days: number
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <p className="text-sm text-muted">{label}</p>
      <div className="num min-w-0 break-words text-right text-sm font-semibold">{children}</div>
    </div>
  )
}

function Body({ draft, gift, onClose, onDone }: { draft: GiftDraft; gift: Address; onClose: () => void; onDone: () => void }) {
  const { t, lang } = usePrefs()
  const queryClient = useQueryClient()
  const { address, chainId } = useAccount()
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { switchChain, isPending: switching } = useSwitchChain()
  const balance = useUsdcBalance(address)
  const [expiryMs] = useState(() => Date.now() + draft.days * 86_400_000)
  const expiry = BigInt(Math.floor(expiryMs / 1000))
  const theme = THEMES[draft.theme]

  const allowance = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, gift] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!address },
  })
  const needsApprove = allowance.data !== undefined && allowance.data < draft.amount.raw

  const approve = useWriteContract()
  const approveReceipt = useWaitForTransactionReceipt({ hash: approve.data, chainId: ARC_CHAIN_ID })
  const create = useWriteContract()
  const createReceipt = useWaitForTransactionReceipt({ hash: create.data, chainId: ARC_CHAIN_ID })

  const refetchAllowance = allowance.refetch
  useEffect(() => {
    if (approveReceipt.isSuccess) void refetchAllowance()
  }, [approveReceipt.isSuccess, refetchAllowance])

  const fee = useQuery({
    queryKey: ['gift-fee', needsApprove, address, draft.to, draft.amount.raw.toString()],
    enabled: !!client && !!address && allowance.data !== undefined,
    staleTime: 10_000,
    retry: 1,
    queryFn: async () => {
      if (!client || !address) throw new Error('missing inputs')
      const gas = needsApprove
        ? await client.estimateContractGas({
            account: address,
            address: USDC_ADDRESS,
            abi: erc20Abi,
            functionName: 'approve',
            args: [gift, draft.amount.raw],
          })
        : await client.estimateContractGas({
            account: address,
            address: gift,
            abi: giftEnvelopesAbi,
            functionName: 'createEnvelope',
            args: [draft.to, draft.amount.raw, expiry, draft.theme, draft.message],
          })
      return gasToFee(client, gas)
    },
  })

  const created = createReceipt.isSuccess && createReceipt.data.status === 'success'
  const recorded = useRef(false)
  useEffect(() => {
    if (!created || recorded.current) return
    recorded.current = true
    void queryClient.invalidateQueries()
  }, [created, queryClient])

  const short = !!balance.amount && draft.amount.gt(balance.amount)
  const wrongNetwork = chainId !== ARC_CHAIN_ID
  const errors = [approve.error, create.error].filter(Boolean)
  const rejected = errors.some((e) => /user rejected|user denied|rejected the request/i.test(e?.message ?? ''))
  const failed = (errors.length > 0 && !rejected) || (approveReceipt.isSuccess && approveReceipt.data.status === 'reverted') || (createReceipt.isSuccess && createReceipt.data.status === 'reverted')
  const approving = approve.isPending || (!!approve.data && approveReceipt.isLoading)
  const creating = create.isPending || (!!create.data && createReceipt.isLoading)

  if (created && create.data) {
    return (
      <div className="pb-2 text-center">
        <CircleCheck className="mx-auto size-14 text-accent" aria-hidden="true" />
        <h2 className="display mt-3 text-2xl">{t('gift.created_ok')}</h2>
        <p className="display num mt-1 text-4xl">
          {fmtUsdc(draft.amount)} <span className="text-lg text-muted">USDC</span>
        </p>
        <a
          href={buildTxExplorerUrl(ARC_CHAIN_ID, create.data)}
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

  const busy = approving || creating
  return (
    <div>
      <h2 className="display text-2xl text-balance">{t('gift.review_title')}</h2>
      <div className={`mt-3 flex items-center gap-3 rounded-2xl bg-gradient-to-r ${theme.gradient} p-3 ${theme.text}`}>
        <theme.icon className="size-6" aria-hidden="true" />
        <span className="text-sm font-bold">{t(theme.label)}</span>
      </div>
      <p className="display num mt-3 text-5xl">
        {fmtUsdc(draft.amount)} <span className="text-lg font-semibold text-muted">USDC</span>
      </p>

      <div className="card-inner mt-4 p-4">
        <p className="eyebrow">{t('review.to')}</p>
        <p className="num mt-1.5 select-all break-all font-mono text-[13px] leading-6">{draft.to}</p>
        {draft.label && <p className="mt-1 text-sm font-semibold text-accent">{draft.label}</p>}
      </div>

      <div className="mt-2 divide-y divide-line/10">
        {draft.message && <Row label={t('gift.message')}>{draft.message}</Row>}
        <Row label={t('gift.expiry')}>{fmtDate(expiryMs, lang)}</Row>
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
        <Row label={t('gift.contract')}>
          <a
            href={buildAddressExplorerUrl(ARC_CHAIN_ID, gift)}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-mono text-xs text-accent underline-offset-4 hover:underline"
          >
            {gift}
          </a>
        </Row>
      </div>

      <div className="mt-3 space-y-2.5">
        <Notice>
          <span className="inline-flex items-start gap-1.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            {needsApprove
              ? t('gift.step_approve', { amount: fmtUsdc(draft.amount) })
              : `${t('gift.step_create')} ${t('gift.refund_hint')}`}
          </span>
        </Notice>
        <Notice>{t('gift.public_note')}</Notice>
        {short && <Notice tone="warn">{t('send.err_balance')}</Notice>}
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
            disabled={busy || short}
            onClick={() => {
              approve.reset()
              approve.writeContract({
                address: USDC_ADDRESS,
                abi: erc20Abi,
                functionName: 'approve',
                args: [gift, draft.amount.raw],
                chainId: ARC_CHAIN_ID,
              })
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
            disabled={busy || short || allowance.data === undefined}
            onClick={() => {
              create.reset()
              create.writeContract({
                address: gift,
                abi: giftEnvelopesAbi,
                functionName: 'createEnvelope',
                args: [draft.to, draft.amount.raw, expiry, draft.theme, draft.message],
                chainId: ARC_CHAIN_ID,
              })
            }}
          >
            {creating ? (
              <>
                <Loader2 className="size-4 animate-spin" /> {create.isPending ? t('review.wallet') : t('review.confirming')}
              </>
            ) : (
              t('gift.send_btn')
            )}
          </Button>
        )}
      </div>
    </div>
  )
}

export function GiftReviewSheet({
  draft,
  onClose,
  onDone,
}: {
  draft: GiftDraft | null
  onClose: () => void
  onDone: () => void
}) {
  const { t } = usePrefs()
  return (
    <Sheet open={!!draft} onClose={onClose} title={t('gift.review_title')}>
      {draft && GIFT_ADDRESS && <Body draft={draft} gift={GIFT_ADDRESS} onClose={onClose} onDone={onDone} />}
    </Sheet>
  )
}
