import { useState } from 'react'
import { useAccount, useBlockNumber, useDisconnect } from 'wagmi'
import { getAddress, isAddress } from 'viem'
import { ExternalLink, Trash2 } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { contactsStore, removeContact, saveContact } from '@/lib/data'
import { useStore } from '@/lib/store'
import { buildAddressExplorerUrl, requireChain } from '@/onchain-facts'
import { getNetwork } from '@/lib/networks'
import { ConnectCard } from './Shell'
import { WalletBalances } from './WalletBalances'
import { Button, CopyButton, Notice, Segmented } from './ui'

function NetworkStatus() {
  const { t } = usePrefs()
  const { isConnected, chainId } = useAccount()
  const block = useBlockNumber({ chainId: ARC_CHAIN_ID, query: { refetchInterval: 6000 } })
  const chain = requireChain(ARC_CHAIN_ID)
  const walletNetwork = getNetwork(chainId)
  const wallet = !isConnected ? 'profile.disconnected' : walletNetwork ? 'profile.ok' : 'profile.wrong'
  const rows: [string, string][] = [
    [t('profile.network'), chain.name],
    [t('profile.chain_id'), String(chain.chainId)],
    [t('profile.block'), block.data !== undefined ? block.data.toLocaleString('en-US') : '…'],
  ]
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-lg">{t('profile.status')}</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface2/70 px-2.5 py-1 text-xs font-semibold">
          <span className={`size-2 rounded-full ${block.isError ? 'bg-coral' : 'bg-lime'}`} aria-hidden="true" />
          Arc Testnet
        </span>
      </div>
      <dl className="mt-2 divide-y divide-line/10">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-2.5 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="num font-semibold">{value}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between py-2.5 text-sm">
          <dt className="text-muted">{t('profile.wallet_net')}</dt>
          <dd className={`font-semibold ${wallet === 'profile.wrong' ? 'text-coral' : ''}`}>{wallet === 'profile.ok' && walletNetwork ? walletNetwork.name : t(wallet)}</dd>
        </div>
      </dl>
    </section>
  )
}

function AddressBook() {
  const { t } = usePrefs()
  const contacts = useStore(contactsStore)
  const [name, setName] = useState('')
  const [addr, setAddr] = useState('')
  const [invalid, setInvalid] = useState(false)

  const add = () => {
    if (!name.trim() || !isAddress(addr.trim())) {
      setInvalid(true)
      return
    }
    saveContact(getAddress(addr.trim()), name)
    setName('')
    setAddr('')
    setInvalid(false)
  }

  return (
    <section className="card p-5">
      <h2 className="display text-lg font-bold">{t('me.book')}</h2>
      {contacts.length === 0 ? (
        <p className="mt-2 text-sm text-muted text-pretty">{t('me.book_empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line/10">
          {contacts.map((c) => (
            <li key={c.address} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{c.name}</p>
                <p className="num break-all font-mono text-[11px] text-muted">{c.address}</p>
              </div>
              <button
                onClick={() => removeContact(c.address)}
                aria-label={`${t('common.remove')} ${c.name}`}
                className="focus-ring grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-coral"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 space-y-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder={t('common.name')}
          aria-label={t('common.name')}
          className="focus-ring card-inner min-h-11 w-full px-3 text-sm outline-none"
        />
        <input
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          placeholder="0x…"
          aria-label="0x address"
          autoCapitalize="off"
          spellCheck={false}
          className="focus-ring card-inner num min-h-11 w-full px-3 font-mono text-xs outline-none"
        />
        {invalid && (
          <p role="alert" className="text-xs text-coral">
            {t('me.book_invalid')}
          </p>
        )}
        <Button variant="soft" className="w-full" onClick={add}>
          {t('common.add')}
        </Button>
      </div>
    </section>
  )
}

export function MeScreen() {
  const { t, lang, setLang, theme, setTheme } = usePrefs()
  const { address, isConnected } = useAccount()
  const { disconnect } = useDisconnect()

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl font-bold">{t('me.title')}</h1>

      {isConnected && address ? (
        <section className="card p-5">
          <p className="eyebrow">{t('me.wallet')}</p>
          <p className="num mt-2 break-all font-mono text-[13px] leading-6" aria-label={t('me.address')}>
            {address}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <CopyButton value={address} className="bg-surface2" />
            <a
              href={buildAddressExplorerUrl(ARC_CHAIN_ID, address)}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold hover:bg-surface2/70"
            >
              {t('common.explorer')} <ExternalLink className="size-3.5" />
            </a>
            <Button variant="ghost" className="ml-auto min-h-11 text-xs text-coral" onClick={() => disconnect()}>
              {t('common.disconnect')}
            </Button>
          </div>
        </section>
      ) : (
        <ConnectCard />
      )}

      <section className="card space-y-4 p-5">
        <div>
          <p className="eyebrow mb-2">{t('common.language')}</p>
          <Segmented
            label={t('common.language')}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'en', label: 'English' },
              { value: 'bn', label: 'বাংলা' },
            ]}
          />
        </div>
        <div>
          <p className="eyebrow mb-2">{t('common.theme')}</p>
          <Segmented
            label={t('common.theme')}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'dark', label: t('me.theme_dark') },
              { value: 'light', label: t('me.theme_light') },
            ]}
          />
        </div>
      </section>

      <NetworkStatus />
      <WalletBalances />
      <AddressBook />

      <Notice tone="warn" title={t('me.testnet_title')}>
        {t('me.testnet_body')}
      </Notice>
    </div>
  )
}
