import type { Connector } from 'wagmi'

export type WalletId = 'metamask' | 'bitget' | 'trust'

export interface WalletDef {
  id: WalletId
  name: string
  /** Reverse-DNS ids that wallets announce through EIP-6963. */
  rdns: string[]
  installUrl: string
  /** Opens this page inside the wallet's own in-app browser (for phones). */
  openInApp: (pageUrl: string) => string
  /** Brand-ish tile colours used when the wallet does not provide an icon. */
  colors: [string, string]
}

export const WALLETS: readonly WalletDef[] = [
  {
    id: 'metamask',
    name: 'MetaMask',
    rdns: ['io.metamask', 'io.metamask.flask'],
    installUrl: 'https://metamask.io/download',
    openInApp: (url) => `https://metamask.app.link/dapp/${url.replace(/^https?:\/\//, '')}`,
    colors: ['#F6851B', '#E2761B'],
  },
  {
    id: 'bitget',
    name: 'Bitget Wallet',
    rdns: ['com.bitget.web3', 'com.bitget.wallet', 'com.bitkeep.web3', 'com.bitkeep'],
    installUrl: 'https://web3.bitget.com/en/wallet-download',
    openInApp: (url) => `https://bkcode.vip?action=dapp&url=${encodeURIComponent(url)}`,
    colors: ['#00F0FF', '#0A6CFF'],
  },
  {
    id: 'trust',
    name: 'Trust Wallet',
    rdns: ['com.trustwallet.app', 'com.trustwallet'],
    installUrl: 'https://trustwallet.com/download',
    openInApp: (url) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(url)}`,
    colors: ['#3375BB', '#0500FF'],
  },
]

interface FlaggedProvider {
  isMetaMask?: boolean
  isBitKeep?: boolean
  isBitget?: boolean
  isBitgetWallet?: boolean
  isTrust?: boolean
  isTrustWallet?: boolean
}

function injectedProvider(): FlaggedProvider | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { ethereum?: FlaggedProvider }).ethereum
}

/** Which wallet owns window.ethereum, judged from the flags wallets set. Bitget also sets isMetaMask, so it is checked first. */
export function injectedWalletId(): WalletId | 'other' | undefined {
  const eth = injectedProvider()
  if (!eth) return undefined
  if (eth.isBitKeep || eth.isBitget || eth.isBitgetWallet) return 'bitget'
  if (eth.isTrust || eth.isTrustWallet) return 'trust'
  if (eth.isMetaMask) return 'metamask'
  return 'other'
}

export interface WalletMatch {
  connector?: Connector
  /** True when the wallet was found by its own announcement or by the browser's injected provider. */
  detected: boolean
}

/** Finds the wagmi connector for a wallet: its EIP-6963 announcement first, then the generic injected provider. */
export function matchWallet(def: WalletDef, connectors: readonly Connector[]): WalletMatch {
  const announced = connectors.find((c) => def.rdns.includes(c.id))
  if (announced) return { connector: announced, detected: true }
  if (injectedWalletId() === def.id) {
    const generic = connectors.find((c) => c.id === 'injected')
    if (generic) return { connector: generic, detected: true }
  }
  return { detected: false }
}

/** A browser wallet that is none of the three above (an unflagged window.ethereum or another announced wallet). */
export function otherWallets(connectors: readonly Connector[]): Connector[] {
  const known = new Set(WALLETS.flatMap((w) => w.rdns))
  const announced = connectors.filter((c) => c.id !== 'injected' && !known.has(c.id))
  if (announced.length > 0) return announced
  const generic = connectors.find((c) => c.id === 'injected')
  return generic && injectedWalletId() === 'other' ? [generic] : []
}

export function isMobileBrowser(): boolean {
  return typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)
}
