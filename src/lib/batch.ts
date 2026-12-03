import { getAddress, isAddress, type Address } from 'viem'
import { ARC_CHAIN_ID } from '@/config'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { Amount, parseAmount } from '@/onchain-money'

const configured = import.meta.env.VITE_BATCH_PAY_ADDRESS as string | undefined

/** The deployed BatchPay contract on Arc Testnet, set in `.env`. */
export const BATCH_ADDRESS: Address | undefined = configured && isAddress(configured) ? configured : undefined

export const MAX_BATCH = 100

export interface BatchRow {
  id: string
  name: string
  wallet: string
  amount: string
}

export type RowStatus = 'ok' | 'invalid_wallet' | 'invalid_amount' | 'self' | 'duplicate' | 'skipped'

export interface RowCheck {
  status: RowStatus
  /** True when this row will be paid. */
  payable: boolean
  /** True when the same wallet appears on more than one row. */
  dupe: boolean
  address?: Address
  amount?: Amount
}

export function newRow(partial: Partial<Omit<BatchRow, 'id'>> = {}): BatchRow {
  return { id: crypto.randomUUID().slice(0, 8), name: '', wallet: '', amount: '', ...partial }
}

const BANGLA_DIGITS: Record<string, string> = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' }

function latinDigits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => BANGLA_DIGITS[d] ?? d)
}

/** "1,500.50" and "1500,5" both become plain decimals. */
function cleanAmount(raw: string): string {
  const text = latinDigits(raw).replace(/[^\d.,]/g, '')
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) return text.replace(/,/g, '')
  return text.replace(',', '.')
}

function detectDelimiter(line: string): string {
  const counts = [',', ';', '\t'].map((d) => [d, line.split(d).length - 1] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][0]
}

function splitLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"'
        i++
      } else quoted = !quoted
    } else if (ch === delimiter && !quoted) {
      cells.push(current.trim())
      current = ''
    } else current += ch
  }
  cells.push(current.trim())
  return cells
}

/** Parses a `name, wallet, amount` CSV. A header row is detected and may reorder the columns. */
export function parseCsv(text: string): BatchRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length === 0) return []
  const delimiter = detectDelimiter(lines[0])
  const first = splitLine(lines[0], delimiter).map((c) => c.toLowerCase())
  const hasHeader = first.some((c) => ['name', 'wallet', 'address', 'amount'].includes(c)) && !/0x[0-9a-f]{40}/i.test(lines[0])
  let nameAt = 0
  let walletAt = 1
  let amountAt = 2
  if (hasHeader) {
    const find = (...names: string[]) => first.findIndex((c) => names.includes(c))
    const n = find('name')
    const w = find('wallet', 'address', 'wallet address')
    const a = find('amount', 'usdc', 'amount (usdc)')
    if (n >= 0) nameAt = n
    if (w >= 0) walletAt = w
    if (a >= 0) amountAt = a
  }
  return lines.slice(hasHeader ? 1 : 0).map((line) => {
    const cells = splitLine(line, delimiter)
    return newRow({ name: cells[nameAt] ?? '', wallet: cells[walletAt] ?? '', amount: cleanAmount(cells[amountAt] ?? '') })
  })
}

const LOOSE_ADDRESS = /[0O][xX][0-9a-zA-Z]{40}/

/** Free text from a photo or a paste: finds a wallet and an amount on each line. */
export function parseLines(text: string): BatchRow[] {
  const rows: BatchRow[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = latinDigits(rawLine).trim()
    if (!line) continue
    const found = LOOSE_ADDRESS.exec(line)
    let wallet = ''
    let rest = line
    if (found) {
      const fixed = `0x${found[0].slice(2).replace(/[Oo]/g, '0').replace(/[lI]/g, '1')}`
      wallet = /^0x[0-9a-fA-F]{40}$/.test(fixed) ? fixed : `0x${found[0].slice(2)}`
      rest = line.replace(found[0], ' ')
    }
    const numbers = [...rest.matchAll(/\d[\d,]*(?:\.\d+)?/g)]
    const last = numbers[numbers.length - 1]
    if (!found && numbers.length === 0) continue
    const amount = last ? cleanAmount(last[0]) : ''
    const name = (last ? rest.replace(last[0], ' ') : rest).replace(/[,;|\t:=\-–—$৳]+/g, ' ').replace(/\s+/g, ' ').trim()
    rows.push(newRow({ name, wallet, amount }))
  }
  return rows
}

/** Pasted or scanned text: a delimited table when it looks like one, otherwise line by line. */
export function parseAnyRows(text: string): BatchRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const delimited = lines.length > 0 && lines.every((l) => (l.match(/[,;\t]/g)?.length ?? 0) >= 2)
  return delimited ? parseCsv(text) : parseLines(text)
}

export const SAMPLE_CSV = 'name,wallet,amount\nFriend One,0x_PASTE_WALLET_ADDRESS_HERE,1.50\nFriend Two,0x_PASTE_WALLET_ADDRESS_HERE,2.00\n'

/** Checks every row. Duplicate wallets are flagged, and skipped after the first when `blockDup` is on. */
export function checkRows(rows: BatchRow[], self: Address | undefined, blockDup: boolean): RowCheck[] {
  const parsed = rows.map((row) => {
    const wallet = row.wallet.trim()
    const address = isAddress(wallet) ? getAddress(wallet) : undefined
    let amount: Amount | undefined
    try {
      const text = row.amount.trim()
      const decimals = text.split('.')[1]?.length ?? 0
      if (text && decimals <= USDC_DECIMALS) {
        const value = parseAmount(ARC_CHAIN_ID, text)
        if (value.isPositive()) amount = value
      }
    } catch {
      amount = undefined
    }
    return { address, amount }
  })

  const counts = new Map<string, number>()
  for (const { address } of parsed) {
    if (address) counts.set(address, (counts.get(address) ?? 0) + 1)
  }
  const firstPayer = new Map<string, number>()

  return parsed.map(({ address, amount }, index): RowCheck => {
    if (!address) return { status: 'invalid_wallet', payable: false, dupe: false }
    const dupe = (counts.get(address) ?? 0) > 1
    if (self && address.toLowerCase() === self.toLowerCase()) return { status: 'self', payable: false, dupe, address, amount }
    if (!amount) return { status: 'invalid_amount', payable: false, dupe, address }
    if (!dupe) return { status: 'ok', payable: true, dupe, address, amount }
    const first = firstPayer.get(address)
    if (first === undefined) firstPayer.set(address, index)
    if (blockDup && first !== undefined) return { status: 'skipped', payable: false, dupe, address, amount }
    return { status: 'duplicate', payable: true, dupe, address, amount }
  })
}
