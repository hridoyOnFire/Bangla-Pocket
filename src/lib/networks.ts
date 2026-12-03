import { getAddress, isAddress, type Address, type Chain } from 'viem'
import { arbitrumSepolia, arcTestnet, baseSepolia, polygonAmoy } from 'viem/chains'
import { getUsdc, requireChain } from '@/onchain-facts'

export type TokenSymbol = 'USDC' | 'USDT'

export interface TokenInfo {
  symbol: TokenSymbol
  address: Address
  decimals: number
  /** True for tokens whose address was added by hand (testnet USDT): shown with a "test token" label. */
  testToken: boolean
}

export interface Network {
  chain: Chain
  chainId: number
  name: string
  nativeSymbol: string
  nativeDecimals: number
  rpc: string
  /** On Arc the network fee is paid in USDC; everywhere else in the native coin. */
  feeInUsdc: boolean
  usdc: TokenInfo
  usdt?: TokenInfo
}

/**
 * Testnet USDT contracts. There are no official testnet USDT addresses in the app's chain data, so paste the
 * address you trust for each network here (and its decimals if not 6). A network left empty hides USDT.
 */
export const USDT_TEST_TOKENS: Record<number, { address: string; decimals?: number } | undefined> = {
  [arcTestnet.id]: undefined,
  [baseSepolia.id]: undefined,
  [arbitrumSepolia.id]: undefined,
  [polygonAmoy.id]: undefined,
}

function build(chain: Chain): Network {
  const fact = requireChain(chain.id)
  const usdcFact = getUsdc(chain.id)
  if (!usdcFact) throw new Error(`USDC is missing from the onchain facts for ${fact.name}`)
  const pasted = USDT_TEST_TOKENS[chain.id]
  const usdt: TokenInfo | undefined =
    pasted && isAddress(pasted.address, { strict: false })
      ? { symbol: 'USDT', address: getAddress(pasted.address), decimals: pasted.decimals ?? 6, testToken: true }
      : undefined
  return {
    chain,
    chainId: chain.id,
    name: fact.name,
    nativeSymbol: fact.nativeCurrency.symbol,
    nativeDecimals: fact.nativeCurrency.decimals,
    rpc: fact.rpcUrls[0] ?? '',
    feeInUsdc: fact.nativeCurrency.isUsdc,
    usdc: { symbol: 'USDC', address: usdcFact.address as Address, decimals: usdcFact.decimals, testToken: false },
    usdt,
  }
}

/** Arc Testnet first, then the other supported test networks. */
export const NETWORKS: readonly Network[] = [arcTestnet, baseSepolia, arbitrumSepolia, polygonAmoy].map(build)

export function getNetwork(chainId: number | undefined): Network | undefined {
  return NETWORKS.find((network) => network.chainId === chainId)
}

export function tokensOf(network: Network): TokenInfo[] {
  return network.usdt ? [network.usdc, network.usdt] : [network.usdc]
}

export function tokenOf(network: Network, symbol: TokenSymbol): TokenInfo | undefined {
  return symbol === 'USDT' ? network.usdt : network.usdc
}

/** Rescales a raw token amount to the 6-decimal view that history, limits and CSV exports use. */
export function to6(raw: bigint, decimals: number): bigint {
  if (decimals === 6) return raw
  return decimals > 6 ? raw / 10n ** BigInt(decimals - 6) : raw * 10n ** BigInt(6 - decimals)
}
