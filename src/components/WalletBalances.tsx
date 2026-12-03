import { useAccount } from 'wagmi'
import { usePrefs } from '@/i18n/prefs'
import { useNativeBalance, useTokenBalance } from '@/hooks/useTokens'
import { fmtUsdc } from '@/lib/format'
import { NETWORKS, type Network, type TokenInfo } from '@/lib/networks'

function TokenLine({ network, token, owner }: { network: Network; token: TokenInfo; owner: `0x${string}` }) {
  const { t } = usePrefs()
  const { amount, isLoading, isError } = useTokenBalance(network.chainId, token, owner)
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <dt className="text-muted">
        {token.symbol}
        {token.testToken && <span className="ml-1.5 rounded-full bg-sun/20 px-1.5 py-0.5 text-[10px] font-bold text-ink">{t('wb.test_token')}</span>}
      </dt>
      <dd className="num font-semibold">
        {isLoading ? <span className="inline-block h-4 w-14 animate-pulse rounded bg-surface2" /> : isError ? '-' : amount ? fmtUsdc(amount) : '-'}
      </dd>
    </div>
  )
}

function NetworkRow({ network, owner, active }: { network: Network; owner: `0x${string}`; active: boolean }) {
  const { t } = usePrefs()
  const native = useNativeBalance(network, owner)
  return (
    <li className="card-inner p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-extrabold">{network.name}</p>
        {active && <span className="rounded-full bg-lime/20 px-2 py-0.5 text-[10px] font-bold text-accent">{t('wb.active')}</span>}
      </div>
      <dl className="mt-1 divide-y divide-line/10">
        {!network.feeInUsdc && (
          <div className="flex items-center justify-between py-1.5 text-sm">
            <dt className="text-muted">
              {network.nativeSymbol} <span className="text-[11px]">({t('wb.gas')})</span>
            </dt>
            <dd className="num font-semibold">{native.isLoading ? '…' : (native.text ?? '-')}</dd>
          </div>
        )}
        <TokenLine network={network} token={network.usdc} owner={owner} />
        {network.usdt ? (
          <TokenLine network={network} token={network.usdt} owner={owner} />
        ) : (
          <p className="py-1.5 text-xs text-muted">{t('wb.no_usdt')}</p>
        )}
      </dl>
    </li>
  )
}

/** Live native, USDC and USDT balances on every supported test network, read straight from the chain. */
export function WalletBalances() {
  const { t } = usePrefs()
  const { address, chainId } = useAccount()
  if (!address) return null
  return (
    <section className="card space-y-3 p-5">
      <div>
        <h2 className="display text-lg">{t('wb.title')}</h2>
        <p className="text-xs text-muted">{t('wb.hint')}</p>
      </div>
      <ul className="space-y-2">
        {NETWORKS.map((network) => (
          <NetworkRow key={network.chainId} network={network} owner={address} active={network.chainId === chainId} />
        ))}
      </ul>
    </section>
  )
}
