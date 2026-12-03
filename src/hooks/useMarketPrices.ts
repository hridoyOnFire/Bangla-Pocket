import { useQuery } from '@tanstack/react-query'

const ENDPOINT = 'https://api.coingecko.com/api/v3/simple/price?ids=tether,usd-coin,binancecoin&vs_currencies=usd'

export interface MarketPrices {
  USDT?: number
  USDC?: number
  BNB?: number
}

interface PriceResponse {
  tether?: { usd?: number }
  'usd-coin'?: { usd?: number }
  binancecoin?: { usd?: number }
}

const good = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined)

async function fetchPrices(): Promise<{ prices: MarketPrices; updatedAt: number }> {
  const response = await fetch(ENDPOINT)
  if (!response.ok) throw new Error(`prices ${response.status}`)
  const body = (await response.json()) as PriceResponse
  const prices: MarketPrices = { USDT: good(body.tether?.usd), USDC: good(body['usd-coin']?.usd), BNB: good(body.binancecoin?.usd) }
  if (prices.BNB === undefined && prices.USDT === undefined && prices.USDC === undefined) throw new Error('bad price payload')
  return { prices, updatedAt: Date.now() }
}

/**
 * Live USD prices for USDT, USDC and BNB from a public price API.
 * No made-up fallback for BNB: when the fetch fails its quote is simply unavailable.
 * Stablecoins fall back to 1 USD, and `live` says whether the prices are real or assumed.
 */
export function useMarketPrices() {
  const query = useQuery({
    queryKey: ['market-prices'],
    queryFn: fetchPrices,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
  })
  const live = query.data?.prices
  return {
    usd: {
      USDC: live?.USDC ?? 1,
      USDT: live?.USDT ?? 1,
      BNB: live?.BNB,
    },
    live: !!live,
    failed: query.isError,
    updatedAt: query.data?.updatedAt,
    isFetching: query.isFetching,
    refresh: () => void query.refetch(),
  }
}
