import { useQuery } from '@tanstack/react-query'
import { useReadContract, usePublicClient } from 'wagmi'
import { erc20Abi, type Address, type PublicClient } from 'viem'
import { ARC_CHAIN_ID } from '@/config'
import { getUsdc } from '@/onchain-facts'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc, usdcDecimalsFor } from '@/onchain-money'

const usdcFact = getUsdc(ARC_CHAIN_ID)
if (!usdcFact) throw new Error('USDC is missing from the onchain facts for Arc Testnet')

export const USDC_ADDRESS: Address = usdcFact.address as Address
export const USDC_DECIMALS = usdcDecimalsFor(ARC_CHAIN_ID)

/** The single USDC balance, read from the 6-decimal ERC-20 view. */
export function useUsdcBalance(owner?: Address) {
  const query = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: owner ? [owner] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!owner, refetchInterval: 8000 },
  })
  const amount = query.data !== undefined ? Amount.fromRaw(query.data, USDC_DECIMALS) : undefined
  return { amount, isLoading: query.isLoading, refetch: query.refetch }
}

/** Estimated network fee for a USDC transfer, shown in the 6-decimal USDC view. */
export function useTransferFee(from: Address | undefined, to: Address | undefined, raw: bigint | undefined) {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  return useQuery({
    queryKey: ['transfer-fee', from, to, raw?.toString()],
    enabled: !!client && !!from && !!to && raw !== undefined,
    staleTime: 10_000,
    retry: 1,
    queryFn: async () => {
      if (!client || !from || !to || raw === undefined) throw new Error('missing inputs')
      const gas = await client.estimateContractGas({
        account: from,
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [to, raw],
      })
      const fees = await client.estimateFeesPerGas().catch(() => null)
      const price = fees?.maxFeePerGas ?? (await client.getGasPrice())
      const native = Amount.fromRaw(gas * price, gasTokenDecimalsFor(ARC_CHAIN_ID))
      return gasTokenToUsdc(ARC_CHAIN_ID, native)
    },
  })
}

/** True when the address holds contract code (EIP-7702 delegated accounts count as wallets). */
export function useIsContract(address: Address | undefined) {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  return useQuery({
    queryKey: ['is-contract', address],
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

/** Converts a gas estimate into a network fee in the 6-decimal USDC view. */
export async function gasToFee(client: PublicClient, gas: bigint): Promise<Amount> {
  const fees = await client.estimateFeesPerGas().catch(() => null)
  const price = fees?.maxFeePerGas ?? (await client.getGasPrice())
  return gasTokenToUsdc(ARC_CHAIN_ID, Amount.fromRaw(gas * price, gasTokenDecimalsFor(ARC_CHAIN_ID)))
}
