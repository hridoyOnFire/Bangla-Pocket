import { getAddress, isAddress } from 'viem'
import { USDC_DECIMALS } from '@/hooks/useUsdc'

export interface PaymentTarget {
  to: string
  amount?: string
  note?: string
}

const AMOUNT = /^\d+(\.\d{1,6})?$/

function fromParams(to: string | null, amount: string | null, note: string | null): PaymentTarget | undefined {
  if (!to || !isAddress(to)) return undefined
  return {
    to: getAddress(to),
    amount: amount && AMOUNT.test(amount) && Number(amount) > 0 ? amount : undefined,
    note: note?.slice(0, 80) || undefined,
  }
}

/** Understands payment links, `ethereum:` URIs and bare wallet addresses (from a QR code or a paste). */
export function parsePaymentInput(input: string): PaymentTarget | undefined {
  const text = input.trim()
  if (!text) return undefined
  if (isAddress(text)) return { to: getAddress(text) }
  if (/^ethereum:/i.test(text)) {
    const [head, query = ''] = text.slice('ethereum:'.length).split('?')
    const params = new URLSearchParams(query)
    const to = head.split(/[@/]/)[0]
    return fromParams(to, params.get('amount'), params.get('note'))
  }
  try {
    const params = new URL(text).searchParams
    return fromParams(params.get('to'), params.get('amount'), params.get('note'))
  } catch {
    return undefined
  }
}

/** Converts a 6-decimal raw USDC amount to a plain decimal string for links. */
export function rawToDecimal(raw: bigint): string {
  const unit = 10n ** BigInt(USDC_DECIMALS)
  const fraction = (raw % unit).toString().padStart(USDC_DECIMALS, '0').replace(/0+$/, '')
  return fraction ? `${raw / unit}.${fraction}` : `${raw / unit}`
}

export function buildPaymentLink(base: string, to: string, amount?: string, note?: string): string {
  const params = new URLSearchParams({ to })
  if (amount) params.set('amount', amount)
  if (note) params.set('note', note)
  return `${base}/pay?${params.toString()}`
}
