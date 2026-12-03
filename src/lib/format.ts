import { Amount } from '@/onchain-money'
import { USDC_DECIMALS } from '@/hooks/useUsdc'

/** Groups digits and keeps at least 2 decimals, up to 6, without rounding the value. */
export function fmtUsdc(amount: Amount): string {
  const [whole, fraction = ''] = amount.toFixed(USDC_DECIMALS).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${fraction.replace(/0+$/, '').padEnd(2, '0')}`
}

export function fmtRaw(raw: string): string {
  return fmtUsdc(Amount.fromRaw(BigInt(raw), USDC_DECIMALS))
}

export function fmtDate(ts: number, lang: 'en' | 'bn'): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(ts),
  )
}
