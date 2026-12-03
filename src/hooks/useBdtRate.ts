import { useQuery } from '@tanstack/react-query'
import { FALLBACK_BDT_PER_USD, rateToMicro } from '@/lib/rate'

const ENDPOINT = 'https://open.er-api.com/v6/latest/USD'

interface RateResponse {
  result?: string
  rates?: Record<string, number>
  time_last_update_unix?: number
}

async function fetchRate(): Promise<{ rate: number; updatedAt: number }> {
  const response = await fetch(ENDPOINT)
  if (!response.ok) throw new Error(`rate ${response.status}`)
  const body = (await response.json()) as RateResponse
  const rate = body.rates?.BDT
  if (body.result !== 'success' || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error('bad rate payload')
  }
  return { rate, updatedAt: (body.time_last_update_unix ?? 0) * 1000 }
}

/**
 * USD to BDT market rate. USDC is treated as 1 USD.
 * Falls back to a fixed rate only when the live fetch fails, and says so via `source`.
 */
export function useBdtRate() {
  const query = useQuery({
    queryKey: ['bdt-rate'],
    queryFn: fetchRate,
    staleTime: 10 * 60_000,
    refetchInterval: 30 * 60_000,
    retry: 1,
  })
  const live = query.data
  const rate = live?.rate ?? (query.isError ? FALLBACK_BDT_PER_USD : undefined)
  return {
    rate,
    rateMicro: rate !== undefined ? rateToMicro(rate) : undefined,
    source: live ? ('live' as const) : query.isError ? ('fallback' as const) : ('loading' as const),
    updatedAt: live?.updatedAt,
    isFetching: query.isFetching,
    refresh: () => void query.refetch(),
  }
}
