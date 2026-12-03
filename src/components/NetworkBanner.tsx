import { useAccount, useSwitchChain } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { NETWORKS, getNetwork } from '@/lib/networks'
import { Button, Notice } from './ui'

/** True when the wallet is connected but not on Arc Testnet (used by screens that only work on Arc). */
export function useWrongNetwork() {
  const { isConnected, chainId } = useAccount()
  return isConnected && chainId !== ARC_CHAIN_ID
}

const ARC_ONLY_TABS = new Set(['home', 'gift', 'batch', 'activity'])

/** Warns about an unsupported wallet network, and about Arc-only screens while the wallet is on another test network. */
export function NetworkBanner({ tab }: { tab: string }) {
  const { t } = usePrefs()
  const { isConnected, chainId, chain } = useAccount()
  const { switchChain, isPending } = useSwitchChain()
  if (!isConnected) return null

  const network = getNetwork(chainId)
  if (!network) {
    return (
      <div className="mb-3 space-y-2">
        <Notice tone="warn">{t('nb.unsupported', { name: chain?.name ?? String(chainId ?? '') })}</Notice>
        <div className="grid grid-cols-2 gap-2">
          {NETWORKS.map((n) => (
            <Button key={n.chainId} variant="ghost" className="min-h-11 text-xs" disabled={isPending} onClick={() => switchChain({ chainId: n.chainId })}>
              {n.name}
            </Button>
          ))}
        </div>
      </div>
    )
  }

  if (network.chainId !== ARC_CHAIN_ID && ARC_ONLY_TABS.has(tab)) {
    return (
      <div className="mb-3 space-y-2">
        <Notice>{t('nb.arc_only', { name: network.name })}</Notice>
        <Button className="w-full" disabled={isPending} onClick={() => switchChain({ chainId: ARC_CHAIN_ID })}>
          {t('wallet.switch')}
        </Button>
      </div>
    )
  }
  return null
}
