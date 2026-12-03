import { useQuery } from '@tanstack/react-query'
import { useBalance, usePublicClient, useReadContract } from 'wagmi'
import { erc20Abi, formatUnits, type Address } from 'viem'
import { gasTokenDecimalsFor, gasTokenToUsdc, Amount } from '@/onchain-money'
import type { Network, TokenInfo } from '@/lib/networks'

/** A native-coin amount shown with up to 6 decimals (never rounds a real fee down to a plain zero). */
export function formatNative(raw: bigint, decimals: number): string {
  const [whole = '0', fraction = ''] = formatUnits(raw, decimals).split('.')
  const trimmed = fraction.slice(0, 6).replace(/0+$/, '')
  if (trimmed) return `${whole}.${trimmed}`
  return raw > 0n && whole === '0' ? '< 0.000001' : whole
}

/** The balance of one token on one network, read straight from the chain. */
export function useTokenBalance(chainId: number, token: TokenInfo | undefined, owner?: Address) {
  const query = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: owner ? [owner] : undefined,
    chainId,
    query: { enabled: !!owner && !!token, refetchInterval: 20_000 },
  })
  const amount = query.data !== undefined && token ? Amount.fromRaw(query.data, token.decimals) : undefined
  return { amount, isLoading: query.isLoading, isError: query.isError }
}

/** The native-coin balance (ETH, POL or Arc's USDC gas view) on a network. */
export function useNativeBalance(network: Network, owner?: Address) {
  const query = useBalance({ address: owner, chainId: network.chainId, query: { enabled: !!owner, refetchInterval: 20_000 } })
  return {
    raw: query.data?.value,
    text: query.data ? formatNative(query.data.value, network.nativeDecimals) : undefined,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export interface FeeEstimate {
  /** Ready to show, for example "0.000012 ETH" or "0.009 USDC". */
  text: string
  /** Set only when the fee is paid in USDC (Arc), so it can be added to a USDC amount. */
  asUsdc?: Amount
}

/** Estimated network fee for an ERC-20 transfer on the chosen network, in that network's gas coin. */
export function useTokenFee(network: Network, token: TokenInfo | undefined, from?: Address, to?: Address, raw?: bigint) {
  const client = usePublicClient({ chainId: network.chainId })
  return useQuery({
    queryKey: ['token-fee', network.chainId, token?.address, from, to, raw?.toString()],
    enabled: !!client && !!token && !!from && !!to && raw !== undefined,
    staleTime: 10_000,
    retry: 1,
    queryFn: async (): Promise<FeeEstimate> => {
      if (!client || !token || !from || !to || raw === undefined) throw new Error('missing inputs')
      const gas = await client.estimateContractGas({ account: from, address: token.address, abi: erc20Abi, functionName: 'transfer', args: [to, raw] })
      const fees = await client.estimateFeesPerGas().catch(() => null)
      const price = fees?.maxFeePerGas ?? (await client.getGasPrice())
      const wei = gas * price
      if (network.feeInUsdc) {
        const usdc = gasTokenToUsdc(network.chainId, Amount.fromRaw(wei, gasTokenDecimalsFor(network.chainId)))
        return { text: usdc.isZero() ? '< 0.000001 USDC' : `${usdc.toString()} USDC`, asUsdc: usdc }
      }
      return { text: `${formatNative(wei, network.nativeDecimals)} ${network.nativeSymbol}` }
    },
  })
}

/** True when the address holds contract code (EIP-7702 delegated accounts count as wallets). */
export function useIsContractOn(chainId: number, address: Address | undefined) {
  const client = usePublicClient({ chainId })
  return useQuery({
    queryKey: ['is-contract', chainId, address],
    enabled: !!client && !!address,
    staleTime: 60_000,
    queryFn: async () => {
      if (!client || !address) return false
      const code = await client.getCode({ address })
      if (!code || code === '0x') return false
      return !code.toLowerCase().startsWith('0xef0100')
    },
  })
}

/** About 65,000 gas is what a plain ERC-20 transfer typically costs. Used for a fee preview with no wallet connected. */
const TYPICAL_TRANSFER_GAS = 65_000n

/** A rough fee for sending a token on a network, from its current gas price. Clearly an estimate. */
export function useGasPreview(network: Network) {
  const client = usePublicClient({ chainId: network.chainId })
  return useQuery({
    queryKey: ['gas-preview', network.chainId],
    enabled: !!client,
    staleTime: 30_000,
    retry: 1,
    queryFn: async (): Promise<string> => {
      if (!client) throw new Error('no client')
      const price = await client.getGasPrice()
      const wei = TYPICAL_TRANSFER_GAS * price
      if (network.feeInUsdc) {
        const usdc = gasTokenToUsdc(network.chainId, Amount.fromRaw(wei, gasTokenDecimalsFor(network.chainId)))
        return usdc.isZero() ? '< 0.000001 USDC' : `${usdc.toString()} USDC`
      }
      return `${formatNative(wei, network.nativeDecimals)} ${network.nativeSymbol}`
    },
  })
}
