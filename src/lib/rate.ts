const MICRO = 1_000_000n

/** Used only when the live rate cannot be fetched (for example offline). Always labelled as a fallback. */
export const FALLBACK_BDT_PER_USD = 125.73

/** A rate such as 125.5904 as a 6-decimal integer. */
export function rateToMicro(rate: number): bigint {
  return BigInt(Math.round(rate * 1_000_000))
}

/** USDC (6 decimals) to paisa (BDT with 2 decimals), rounded down. */
export function usdcToPaisa(usdcRaw: bigint, rateMicro: bigint): bigint {
  return (usdcRaw * rateMicro) / 10_000_000_000n
}

/** Paisa to USDC (6 decimals), rounded down so a quote never promises more than the rate gives. */
export function paisaToUsdc(paisa: bigint, rateMicro: bigint): bigint {
  if (rateMicro === 0n) return 0n
  return (paisa * 10_000_000_000n) / rateMicro
}

/** "1250.5" to paisa. Returns undefined for more than 2 decimals or an unreadable value. */
export function parseTaka(text: string): bigint | undefined {
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return undefined
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0')
}

export function fmtTaka(paisa: bigint, lang: 'en' | 'bn'): string {
  const formatted = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(paisa) / 100)
  return `৳${formatted}`
}

export function fmtRate(rate: number, lang: 'en' | 'bn'): string {
  return `৳${new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate)}`
}

export { MICRO }
