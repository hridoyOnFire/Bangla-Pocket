import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getAddress, isAddress, type Address } from 'viem'
import { ARC_CHAIN_ID } from '@/config'
import { sentStore } from '@/lib/data'
import { useStore } from '@/lib/store'
import { requireChain } from '@/onchain-facts'
import { Amount } from '@/onchain-money'
import { USDC_ADDRESS, USDC_DECIMALS } from './useUsdc'

export interface HistoryItem {
  hash: string
  /** Log position inside the transaction; one batch transaction holds many transfers. */
  logIndex: number
  ts: number
  dir: 'in' | 'out'
  counterparty: Address
  amountRaw: bigint
  note?: string
  chainId: number
  token: 'USDC' | 'USDT'
  /** True for payments recorded by this app on networks without a full explorer history. */
  local?: boolean
}

interface ExplorerTransfer {
  log_index?: number
  transaction_hash?: string
  timestamp?: string
  from?: { hash?: string }
  to?: { hash?: string }
  total?: { value?: string }
  token?: { address_hash?: string }
}

interface ExplorerPage {
  items?: ExplorerTransfer[]
  next_page_params?: Record<string, string | number> | null
}

const MAX_PAGES = 3

async function fetchTransfers(address: Address): Promise<{ items: HistoryItem[]; more: boolean }> {
  const base = `${requireChain(ARC_CHAIN_ID).explorerBase}/api/v2/addresses/${address}/token-transfers`
  const me = address.toLowerCase()
  const items: HistoryItem[] = []
  let next: Record<string, string | number> | null | undefined
  let page = 0

  do {
    const params = new URLSearchParams({ type: 'ERC-20', token: USDC_ADDRESS })
    for (const [key, value] of Object.entries(next ?? {})) params.set(key, String(value))
    const response = await fetch(`${base}?${params.toString()}`)
    if (!response.ok) throw new Error(`explorer ${response.status}`)
    const body = (await response.json()) as ExplorerPage

    for (const row of body.items ?? []) {
      const from = row.from?.hash
      const to = row.to?.hash
      const value = row.total?.value
      if (!from || !to || !value || !row.transaction_hash || !row.timestamp) continue
      if (row.token?.address_hash?.toLowerCase() !== USDC_ADDRESS.toLowerCase()) continue
      if (!isAddress(from) || !isAddress(to)) continue
      const outgoing = from.toLowerCase() === me
      items.push({
        hash: row.transaction_hash,
        logIndex: row.log_index ?? 0,
        ts: Date.parse(row.timestamp),
        dir: outgoing ? 'out' : 'in',
        counterparty: getAddress(outgoing ? to : from),
        amountRaw: BigInt(value),
        chainId: ARC_CHAIN_ID,
        token: 'USDC',
      })
    }
    next = body.next_page_params
    page += 1
  } while (next && page < MAX_PAGES)

  return { items, more: !!next }
}

/** Arc USDC transfers from the explorer, merged with every payment sent from this app (any supported network). */
export function useHistory(address: Address | undefined) {
  const sent = useStore(sentStore)
  const query = useQuery({
    queryKey: ['history', address],
    enabled: !!address,
    staleTime: 30_000,
    refetchInterval: 45_000,
    retry: 1,
    queryFn: () => fetchTransfers(address as Address),
  })

  const items = useMemo(() => {
    if (!address) return []
    const mine = sent.filter((tx) => tx.from.toLowerCase() === address.toLowerCase())
    const noteKey = (hash: string, who: string) => `${hash.toLowerCase()}|${who.toLowerCase()}`
    const notes = new Map(mine.map((tx) => [noteKey(tx.hash, tx.to), tx.note]))
    const merged = (query.data?.items ?? []).map((item) => ({
      ...item,
      note: item.dir === 'out' ? notes.get(noteKey(item.hash, item.counterparty)) : undefined,
    }))
    const known = new Set(merged.map((item) => item.hash.toLowerCase()))
    for (const tx of mine) {
      const chainId = tx.chainId || ARC_CHAIN_ID
      if (chainId === ARC_CHAIN_ID && known.has(tx.hash.toLowerCase())) continue
      merged.push({
        hash: tx.hash,
        logIndex: tx.logIndex ?? 0,
        ts: tx.ts,
        dir: 'out',
        counterparty: tx.to,
        amountRaw: BigInt(tx.amountRaw),
        note: tx.note,
        chainId,
        token: tx.token ?? 'USDC',
        local: chainId !== ARC_CHAIN_ID,
      })
    }
    return merged.sort((a, b) => b.ts - a.ts)
  }, [address, query.data, sent])

  return { items, isLoading: query.isLoading, isError: query.isError, more: query.data?.more ?? false }
}

function summarize(items: HistoryItem[], partial: boolean, isLoading: boolean) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const month = items.filter((item) => item.ts >= start)
  const zero = Amount.zero(USDC_DECIMALS)
  const sum = (rows: HistoryItem[]) =>
    rows.reduce((total, row) => total.add(Amount.fromRaw(row.amountRaw, USDC_DECIMALS)), zero)

  const out = month.filter((item) => item.dir === 'out')
  const byDay = new Map<number, bigint>()
  const byRecipient = new Map<string, bigint>()
  for (const row of out) {
    const day = new Date(row.ts).getDate()
    byDay.set(day, (byDay.get(day) ?? 0n) + row.amountRaw)
    byRecipient.set(row.counterparty, (byRecipient.get(row.counterparty) ?? 0n) + row.amountRaw)
  }
  const top = [...byRecipient.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .slice(0, 3)
    .map(([who, raw]) => ({ address: who as Address, amount: Amount.fromRaw(raw, USDC_DECIMALS) }))
  return {
    spent: sum(out),
    received: sum(month.filter((item) => item.dir === 'in')),
    byDay,
    daysInMonth: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(),
    today: now.getDate(),
    top,
    partial,
    isLoading,
  }
}

export function useMonthSpend(address: Address | undefined) {
  const history = useHistory(address)
  return useMemo(
    () => summarize(history.items, history.more || history.isError, history.isLoading),
    [history.items, history.more, history.isError, history.isLoading],
  )
}
