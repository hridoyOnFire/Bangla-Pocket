import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useAccount, useConnect, useDisconnect, type Connector } from 'wagmi'
import { ExternalLink, Loader2, LogOut, Smartphone } from 'lucide-react'
import clsx from 'clsx'
import { usePrefs } from '@/i18n/prefs'
import { shortAddress } from '@/lib/data'
import { getNetwork } from '@/lib/networks'
import { WALLETS, isMobileBrowser, matchWallet, otherWallets, type WalletDef } from '@/lib/wallets'
import { Button, CopyButton, Notice, Sheet } from './ui'

interface PickerApi {
  open: () => void
}

const PickerContext = createContext<PickerApi>({ open: () => undefined })

/** Opens the wallet picker (or the connected-wallet panel when a wallet is already connected). */
export function useWalletPicker(): PickerApi {
  return useContext(PickerContext)
}

function Tile({ name, icon, colors }: { name: string; icon?: string; colors: [string, string] }) {
  if (icon) return <img src={icon} alt="" className="size-11 shrink-0 rounded-xl bg-white/90 object-contain p-1" />
  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-xl text-base font-extrabold text-white"
      style={{ background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }}
      aria-hidden="true"
    >
      {name.slice(0, 1)}
    </span>
  )
}

function WalletRow({
  name,
  icon,
  colors,
  connector,
  def,
  pending,
  disabled,
  onConnect,
}: {
  name: string
  icon?: string
  colors: [string, string]
  connector?: Connector
  def?: WalletDef
  pending: boolean
  disabled: boolean
  onConnect: (connector: Connector) => void
}) {
  const { t } = usePrefs()
  const pageUrl = typeof window === 'undefined' ? '' : window.location.origin + window.location.pathname
  return (
    <li className="card-inner flex items-center gap-3 p-3">
      <Tile name={name} icon={icon} colors={colors} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{name}</p>
        <p className={clsx('text-xs', connector ? 'text-accent' : 'text-muted')}>{connector ? t('wp.detected') : t('wp.not_installed')}</p>
      </div>
      {connector ? (
        <Button className="min-h-11 px-4 text-xs" disabled={disabled} onClick={() => onConnect(connector)}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : t('common.connect')}
        </Button>
      ) : (
        def && (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <a
              href={def.installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-accent"
            >
              {t('wp.install')} <ExternalLink className="size-3" aria-hidden="true" />
            </a>
            {isMobileBrowser() && (
              <a
                href={def.openInApp(pageUrl)}
                className="focus-ring inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-accent"
              >
                <Smartphone className="size-3" aria-hidden="true" /> {t('wp.open_app')}
              </a>
            )}
          </div>
        )
      )}
    </li>
  )
}

function PickerBody({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs()
  const { address, isConnected, connector: active, chain, chainId } = useAccount()
  const { disconnect } = useDisconnect()
  const { connectors, connectAsync, isPending, variables } = useConnect()
  const [error, setError] = useState<string>()
  const [switching, setSwitching] = useState(false)

  const others = useMemo(() => otherWallets(connectors), [connectors])
  const matches = useMemo(() => WALLETS.map((def) => ({ def, ...matchWallet(def, connectors) })), [connectors])
  const anyDetected = matches.some((m) => m.detected) || others.length > 0

  const connect = async (connector: Connector) => {
    setError(undefined)
    try {
      await connectAsync({ connector })
      setSwitching(false)
      onClose()
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(/reject|denied|closed|cancel/i.test(message) ? t('wp.rejected') : t('wp.failed'))
    }
  }

  const list = (
    <>
      {!anyDetected && <Notice tone="warn">{t('wp.none')}</Notice>}
      <ul className="space-y-2">
        {matches.map(({ def, connector, detected }) => (
          <WalletRow
            key={def.id}
            name={def.name}
            icon={connector?.icon}
            colors={def.colors}
            connector={detected ? connector : undefined}
            def={def}
            pending={isPending && variables?.connector === connector}
            disabled={isPending}
            onConnect={(c) => void connect(c)}
          />
        ))}
        {others.map((connector) => (
          <WalletRow
            key={connector.uid}
            name={connector.id === 'injected' ? t('wp.other') : connector.name}
            icon={connector.icon}
            colors={['#64748b', '#334155']}
            connector={connector}
            pending={isPending && variables?.connector === connector}
            disabled={isPending}
            onConnect={(c) => void connect(c)}
          />
        ))}
      </ul>
      {isMobileBrowser() && <p className="text-xs text-muted text-pretty">{t('wp.mobile_hint')}</p>}
      {error && <Notice tone="warn">{error}</Notice>}
    </>
  )

  if (isConnected && address && !switching) {
    const network = getNetwork(chainId)
    return (
      <div className="space-y-3">
        <h2 className="display text-2xl font-bold">{t('wp.connected')}</h2>
        <div className="card-inner space-y-2 p-4">
          <p className="eyebrow">{active?.name ?? t('wp.other')}</p>
          <p className="num break-all font-mono text-[13px] leading-6">{address}</p>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm">
              <span className="text-muted">{t('wp.network')}: </span>
              <span className={clsx('font-bold', !network && 'text-coral')}>{network?.name ?? chain?.name ?? t('wp.unsupported')}</span>
            </p>
            <CopyButton value={address} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => setSwitching(true)}>
            {t('wp.switch_wallet')}
          </Button>
          <Button
            variant="ghost"
            className="flex-1"
            onClick={() => {
              disconnect()
              onClose()
            }}
          >
            <LogOut className="size-4" aria-hidden="true" /> {t('wp.disconnect')}
          </Button>
        </div>
        <p className="text-center text-xs text-muted">{shortAddress(address)}</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <h2 className="display text-2xl font-bold">{t('wp.title')}</h2>
      <p className="text-sm text-muted text-pretty">{t('wp.hint')}</p>
      {list}
    </div>
  )
}

export function WalletPickerProvider({ children }: { children: ReactNode }) {
  const { t } = usePrefs()
  const [open, setOpen] = useState(false)
  const api = useMemo<PickerApi>(() => ({ open: () => setOpen(true) }), [])
  const close = useCallback(() => setOpen(false), [])
  return (
    <PickerContext.Provider value={api}>
      {children}
      <Sheet open={open} onClose={close} title={t('wp.title')}>
        {open && <PickerBody onClose={close} />}
      </Sheet>
    </PickerContext.Provider>
  )
}
