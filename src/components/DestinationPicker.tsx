import clsx from 'clsx'
import { usePrefs } from '@/i18n/prefs'
import { NETWORKS, type Network, type TokenSymbol } from '@/lib/networks'
import { Notice, Segmented } from './ui'

export type DestinationKind = 'wallet' | 'exchange'

/** Where the money goes (a wallet or an exchange deposit address), on which network, and which token. */
export function DestinationPicker({
  kind,
  onKind,
  network,
  onNetwork,
  token,
  onToken,
}: {
  kind: DestinationKind
  onKind: (kind: DestinationKind) => void
  network: Network
  onNetwork: (chainId: number) => void
  token: TokenSymbol
  onToken: (token: TokenSymbol) => void
}) {
  const { t } = usePrefs()
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="eyebrow px-1">{t('send.dest')}</p>
        <Segmented
          label={t('send.dest')}
          value={kind}
          onChange={onKind}
          options={[
            { value: 'wallet', label: t('send.dest_wallet') },
            { value: 'exchange', label: t('send.dest_exchange') },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <p className="eyebrow px-1">{t('send.network')}</p>
        <div role="radiogroup" aria-label={t('send.network')} className="grid grid-cols-2 gap-2">
          {NETWORKS.map((n) => {
            const active = n.chainId === network.chainId
            return (
              <button
                key={n.chainId}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onNetwork(n.chainId)}
                className={clsx(
                  'focus-ring min-h-11 rounded-2xl border px-3 text-left text-sm font-bold transition',
                  active ? 'border-lime bg-lime/15 text-ink' : 'border-line/10 bg-surface2/60 text-muted hover:text-ink',
                )}
              >
                {n.name}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="eyebrow px-1">{t('send.token')}</p>
        <Segmented
          label={t('send.token')}
          value={token}
          onChange={onToken}
          options={[
            { value: 'USDC', label: 'USDC' },
            { value: 'USDT', label: network.usdt ? 'USDT' : 'USDT (-)' },
          ]}
        />
        {token === 'USDT' && network.usdt?.testToken && <p className="px-1 text-xs text-muted">{t('send.usdt_test')}</p>}
        {!network.usdt && <p className="px-1 text-xs text-muted">{t('send.usdt_missing', { name: network.name })}</p>}
      </div>

      {kind === 'exchange' && (
        <div className="space-y-2">
          <Notice>{t('send.ex_note')}</Notice>
          <Notice tone="warn">{t('send.ex_testnet_warn')}</Notice>
        </div>
      )}
    </div>
  )
}
