import { isAddress, type Address } from 'viem'
import { Cake, Moon, Trophy } from 'lucide-react'
import type { DictKey } from '@/i18n/en'

const configured = import.meta.env.VITE_GIFT_ENVELOPES_ADDRESS as string | undefined

/** The deployed GiftEnvelopes contract on Arc Testnet, set in `.env`. */
export const GIFT_ADDRESS: Address | undefined = configured && isAddress(configured) ? configured : undefined

export const MAX_MESSAGE_BYTES = 140
export const DURATIONS = [3, 7, 30] as const

export interface GiftTheme {
  id: 0 | 1 | 2
  label: DictKey
  icon: typeof Moon
  gradient: string
  /** Text colour that stays readable on the gradient. */
  text: string
}

export const THEMES: GiftTheme[] = [
  { id: 0, label: 'gift.theme_0', icon: Moon, gradient: 'from-sun to-sun/80', text: 'text-on-sun' },
  { id: 1, label: 'gift.theme_1', icon: Cake, gradient: 'from-sky to-orchid', text: 'text-on-lime' },
  { id: 2, label: 'gift.theme_2', icon: Trophy, gradient: 'from-lime to-orchid', text: 'text-on-lime' },
]

/** Matches the Status enum in GiftEnvelopes.sol. */
export const STATUS = { Open: 1, Claimed: 2, Refunded: 3 } as const

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}
