import { useMemo, useState } from 'react'
import { getAddress, isAddress, type Address } from 'viem'
import { usePrefs } from '@/i18n/prefs'
import { findFriend, friendsStore, linkFriendAddress, type Friend } from '@/lib/data'
import { useStore } from '@/lib/store'
import { Button } from './ui'

export interface Recipient {
  address?: Address
  /** Shown in the review sheet, e.g. @araf_bd. */
  label?: string
  error?: 'invalid' | 'unknown' | 'self'
  needsLink?: Friend
}

/** Turns what the user typed (a 0x address or a @handle from their circle) into a payable address. */
export function useRecipient(input: string, self?: Address): Recipient {
  const friends = useStore(friendsStore)
  return useMemo((): Recipient => {
    const text = input.trim()
    if (!text) return {}
    let address: Address | undefined
    let label: string | undefined
    if (text.startsWith('@')) {
      const friend = findFriend(friends, text)
      if (!friend) return { error: 'unknown' }
      if (!friend.address) return { needsLink: friend }
      address = friend.address
      label = `@${friend.handle}`
    } else if (isAddress(text)) {
      address = getAddress(text)
    } else {
      return { error: 'invalid' }
    }
    if (self && address.toLowerCase() === self.toLowerCase()) return { error: 'self' }
    return { address, label }
  }, [input, friends, self])
}

export function RecipientField({
  id,
  label,
  value,
  onChange,
  rec,
}: {
  id: string
  label: string
  value: string
  onChange: (next: string) => void
  rec: Recipient
}) {
  const { t } = usePrefs()
  const [pasted, setPasted] = useState('')
  const [bad, setBad] = useState(false)
  const message =
    rec.error === 'invalid'
      ? t('send.err_address')
      : rec.error === 'unknown'
        ? t('send.handle_unknown')
        : rec.error === 'self'
          ? t('send.err_self')
          : undefined

  return (
    <div className="space-y-2">
      <div className="card-inner p-4">
        <label htmlFor={id} className="eyebrow">
          {label}
        </label>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="@handle / 0x…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={!!message}
          className="num mt-1 min-h-11 w-full bg-transparent font-mono text-sm outline-none placeholder:text-muted/40"
        />
        {message && (
          <p role="alert" className="mt-1 text-xs text-coral">
            {message}
          </p>
        )}
        {rec.address && rec.label && (
          <p className="num mt-1 break-all font-mono text-[11px] text-muted">{t('send.resolved', { address: rec.address })}</p>
        )}
      </div>

      {rec.needsLink && (
        <div className="tint-sun space-y-2 rounded-2xl p-4">
          <p className="text-sm font-semibold">{t('send.link_title', { handle: `@${rec.needsLink.handle}` })}</p>
          <p className="text-xs text-muted">{t('send.link_body')}</p>
          <div className="flex gap-2">
            <input
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="0x…"
              aria-label="0x address"
              aria-invalid={bad}
              autoCapitalize="off"
              spellCheck={false}
              className="focus-ring num min-h-11 min-w-0 flex-1 rounded-xl border border-line/10 bg-surface/70 px-3 font-mono text-xs outline-none"
            />
            <Button
              className="min-h-11"
              disabled={!pasted.trim()}
              onClick={() => {
                if (!isAddress(pasted.trim())) {
                  setBad(true)
                  return
                }
                linkFriendAddress(rec.needsLink?.handle ?? '', getAddress(pasted.trim()))
                setPasted('')
                setBad(false)
              }}
            >
              {t('send.link_btn')}
            </Button>
          </div>
          {bad && (
            <p role="alert" className="text-xs text-coral">
              {t('send.err_address')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
