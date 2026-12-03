import type { Address } from 'viem'
import { createPersistedStore } from './store'

export interface Contact {
  address: Address
  name: string
  addedAt: number
}

export interface SentTx {
  hash: `0x${string}`
  chainId: number
  from: Address
  to: Address
  /** Stablecoin amount in the 6-decimal view, as a decimal string (USDC and USDT are both counted as 1 USD). */
  amountRaw: string
  /** Which stablecoin was sent. Missing means USDC (older entries). */
  token?: 'USDC' | 'USDT'
  note?: string
  /** Position inside a batch payout, so several payments can share one transaction hash. */
  logIndex?: number
  ts: number
}

export interface SavedRequest {
  id: string
  to: Address
  amountRaw?: string
  note?: string
  ts: number
}

export const contactsStore = createPersistedStore<Contact[]>('orbit.contacts.v1', [])
export const sentStore = createPersistedStore<SentTx[]>('orbit.sent.v1', [])
export const limitStore = createPersistedStore<{ limitRaw: string | null }>('orbit.limit.v1', { limitRaw: null })
export interface Friend {
  handle: string
  name: string
  nameEn?: string
  address?: Address
}

/** The starting Quick Orbit Circle. Wallet addresses are linked by the user, never invented. */
const FRIEND_DEFAULTS: Friend[] = [
  { handle: 'arif', name: 'আরিফ', nameEn: 'Arif' },
  { handle: 'tanha', name: 'তানহা', nameEn: 'Tanha' },
  { handle: 'rafi', name: 'রাফি', nameEn: 'Rafi' },
  { handle: 'nusrat', name: 'নুসরাত', nameEn: 'Nusrat' },
  { handle: 'sakib', name: 'সাকিব', nameEn: 'Sakib' },
  { handle: 'mim', name: 'মিম', nameEn: 'Mim' },
]

/** Keeps any friend the user already linked a wallet to; the old unlinked sample names are replaced. */
function initialFriends(): Friend[] {
  let linked: Friend[] = []
  try {
    const raw = localStorage.getItem('orbit.friends.v1')
    if (raw) linked = (JSON.parse(raw) as Friend[]).filter((f) => f.address)
  } catch {
    /* nothing to carry over */
  }
  return [...FRIEND_DEFAULTS, ...linked.filter((f) => !FRIEND_DEFAULTS.some((d) => d.handle === f.handle))]
}

export const friendsStore = createPersistedStore<Friend[]>('orbit.friends.v2', initialFriends())
export interface FeedbackEntry {
  id: string
  rating: number
  message: string
  ts: number
}

export interface TicketEntry {
  id: string
  topic: string
  message: string
  txHash?: string
  ts: number
}

/** Feedback and support tickets are kept on this device; no server receives them. */
export const feedbackStore = createPersistedStore<FeedbackEntry[]>('orbit.feedback.v1', [])
export const ticketStore = createPersistedStore<TicketEntry[]>('orbit.tickets.v1', [])
/** The user's own phone number, shown in messages they share. Never linked to the wallet onchain. */
export const phoneStore = createPersistedStore<{ phone: string | null }>('orbit.phone.v1', { phone: null })
export const requestsStore = createPersistedStore<SavedRequest[]>('orbit.requests.v1', [])

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function findContact(contacts: Contact[], address: string): Contact | undefined {
  return contacts.find((c) => same(c.address, address))
}

export function hasPaidBefore(sent: SentTx[], from: string, to: string): boolean {
  return sent.some((tx) => same(tx.from, from) && same(tx.to, to))
}

export function saveContact(address: Address, name: string) {
  const list = contactsStore.get().filter((c) => !same(c.address, address))
  contactsStore.set([{ address, name: name.trim(), addedAt: Date.now() }, ...list])
}

export function removeContact(address: string) {
  contactsStore.set(contactsStore.get().filter((c) => !same(c.address, address)))
}

export function logSent(tx: SentTx) {
  const list = sentStore.get()
  if (list.some((existing) => existing.hash === tx.hash && (existing.logIndex ?? 0) === (tx.logIndex ?? 0))) return
  sentStore.set([tx, ...list].slice(0, 500))
}

export function addRequest(request: SavedRequest) {
  requestsStore.set([request, ...requestsStore.get()].slice(0, 50))
}

export function removeRequest(id: string) {
  requestsStore.set(requestsStore.get().filter((r) => r.id !== id))
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function setMonthlyLimit(limitRaw: string | null) {
  limitStore.set({ limitRaw })
}


export function linkFriendAddress(handle: string, address: Address) {
  friendsStore.set(friendsStore.get().map((f) => (f.handle.toLowerCase() === handle.toLowerCase() ? { ...f, address } : f)))
}

export function findFriend(friends: Friend[], handle: string): Friend | undefined {
  const clean = handle.replace(/^@/, '').toLowerCase()
  return friends.find((f) => f.handle.toLowerCase() === clean)
}

export function saveFeedback(entry: FeedbackEntry) {
  feedbackStore.set([entry, ...feedbackStore.get()].slice(0, 50))
}

export function saveTicket(entry: TicketEntry) {
  ticketStore.set([entry, ...ticketStore.get()].slice(0, 50))
}

export function setPhone(phone: string | null) {
  phoneStore.set({ phone })
}
