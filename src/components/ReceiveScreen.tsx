import { useEffect, useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { toast } from 'sonner'
import { MessageCircle, MessageSquare, Pencil, ScanLine, Share2 } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config'
import { usePrefs } from '@/i18n/prefs'
import { USDC_DECIMALS } from '@/hooks/useUsdc'
import { phoneStore, setPhone } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { buildPaymentLink, rawToDecimal, type PaymentTarget } from '@/lib/payment-link'
import { normalizeBdPhone } from '@/lib/phone'
import { getShareBase } from '@/lib/share'
import { useStore } from '@/lib/store'
import { Amount, parseAmount } from '@/onchain-money'
import { QrTile } from './QrTile'
import { ScanSheet } from './ScanScreen'
import { ConnectCard } from './Shell'
import { Button, CopyButton, Segmented } from './ui'

type QrMode = 'link' | 'address'

function PhoneCard() {
  const { t } = usePrefs()
  const { phone } = useStore(phoneStore)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const isEditing = editing || !phone

  const save = () => {
    const normalized = normalizeBdPhone(text)
    if (!normalized) {
      setBad(true)
      return
    }
    setPhone(normalized)
    setEditing(false)
    setBad(false)
  }

  return (
    <div className="card-inner p-4">
      <p className="eyebrow">{t('receive.phone')}</p>
      {isEditing ? (
        <div className="mt-2 space-y-2">
          {!phone && <p className="text-sm text-muted">{t('receive.phone_empty')}</p>}
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              inputMode="tel"
              autoComplete="tel"
              placeholder={t('receive.phone_ph')}
              aria-label={t('receive.phone')}
              aria-invalid={bad}
              className="focus-ring num min-h-12 min-w-0 flex-1 rounded-xl border border-line/10 bg-surface/60 px-3 text-base outline-none"
            />
            <Button disabled={!text.trim()} onClick={save}>
              {t('common.save')}
            </Button>
          </div>
          {bad && (
            <p role="alert" className="text-xs text-coral">
              {t('receive.phone_err')}
            </p>
          )}
          {phone && (
            <Button variant="ghost" className="min-h-11 px-2 text-xs" onClick={() => setEditing(false)}>
              {t('common.cancel')}
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="display num text-2xl">{phone}</p>
          <div className="flex items-center gap-1">
            <CopyButton value={phone} label={t('common.copy')} className="bg-surface2" />
            <button
              onClick={() => {
                setText(phone ?? '')
                setEditing(true)
              }}
              aria-label={t('receive.phone')}
              title={t('receive.phone')}
              className="focus-ring grid size-11 place-items-center rounded-xl hover:bg-surface2/70"
            >
              <Pencil className="size-4" />
            </button>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-muted text-pretty">{t('receive.phone_note')}</p>
    </div>
  )
}

export function ReceiveScreen({ onScanned, prefillNote }: { onScanned: (target: PaymentTarget) => void; prefillNote?: string }) {
  const { t, lang } = usePrefs()
  const { address, isConnected } = useAccount()
  const { phone } = useStore(phoneStore)
  const [mode, setMode] = useState<QrMode>('link')
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState(prefillNote ?? '')
  const [base, setBase] = useState<string>()
  const [scanning, setScanning] = useState(false)

  useEffect(() => {
    let live = true
    void getShareBase().then((url) => live && setBase(url))
    return () => {
      live = false
    }
  }, [])

  const amount = useMemo((): Amount | undefined => {
    if (!amountText || (amountText.split('.')[1]?.length ?? 0) > USDC_DECIMALS) return undefined
    try {
      const value = parseAmount(ARC_CHAIN_ID, amountText)
      return value.isPositive() ? value : undefined
    } catch {
      return undefined
    }
  }, [amountText])

  if (!isConnected || !address) return <ConnectCard />

  const cleanNote = note.trim() || undefined
  const amountDecimal = amount ? rawToDecimal(amount.raw) : undefined
  const link = base ? buildPaymentLink(base, address, amountDecimal, cleanNote) : undefined
  const qrValue = mode === 'address' ? address : base ? buildPaymentLink(base, address, amountDecimal) : undefined

  const message = [
    t('receive.msg_intro'),
    phone ? `${t('receive.msg_phone')}: ${phone}` : undefined,
    `${t('receive.msg_wallet')}: ${address}`,
    amount ? `${t('receive.msg_amount')}: ${fmtUsdc(amount)} USDC` : undefined,
    cleanNote ? `${t('receive.msg_note_label')}: ${cleanNote}` : undefined,
    link ? `${t('receive.msg_link')}: ${link}` : undefined,
  ]
    .filter(Boolean)
    .join('\n')

  const copyMessage = () => {
    void navigator.clipboard
      ?.writeText(message)
      .then(() => toast.success(t('receive.copied_msg')))
      .catch(() => undefined)
  }
  const opened = (app: string) => toast(t('receive.opened', { app }))

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl">{t('receive.title')}</h1>

      <section className="card space-y-3 p-4">
        <PhoneCard />
        <div className="card-inner p-4">
          <p className="eyebrow">{t('receive.wallet')}</p>
          <p className="num mt-1.5 select-all break-all font-mono text-[13px] leading-6">{address}</p>
          <CopyButton value={address} label={t('common.copy')} className="mt-1 bg-surface2" />
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="display text-lg">{t('receive.qr')}</h2>
        <Segmented
          label={t('receive.qr')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'link', label: t('receive.qr_link') },
            { value: 'address', label: t('receive.qr_address') },
          ]}
        />
        {mode === 'link' && (
          <div className="card-inner p-4">
            <label htmlFor="rcv-amount" className="eyebrow">
              {t('receive.amount')}
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="rcv-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amountText}
                onChange={(e) => {
                  const next = e.target.value.replace(',', '.')
                  if (/^\d*\.?\d*$/.test(next)) setAmountText(next)
                }}
                className="display num min-w-0 flex-1 bg-transparent text-2xl outline-none placeholder:text-muted/40"
              />
              <span className="text-sm font-bold text-muted">USDC</span>
            </div>
          </div>
        )}
        <div className="text-center">
          {qrValue ? (
            <QrTile value={qrValue} label={t('receive.qr')} />
          ) : (
            <div className="mx-auto size-[232px] animate-pulse rounded-3xl bg-surface2/70" />
          )}
          <p className="mt-2 text-xs text-muted text-pretty">{t('receive.qr_hint')}</p>
        </div>
        <Button variant="soft" className="w-full" onClick={() => setScanning(true)}>
          <ScanLine className="size-4" aria-hidden="true" /> {t('receive.scan')}
        </Button>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="display text-lg">{t('receive.share')}</h2>
        <div className="card-inner p-4">
          <label htmlFor="rcv-note" className="eyebrow">
            {t('receive.msg_note')}
          </label>
          <input
            id="rcv-note"
            value={note}
            maxLength={80}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 min-h-11 w-full bg-transparent text-sm outline-none"
          />
        </div>
        <pre className="card-inner whitespace-pre-wrap break-words p-4 font-sans text-xs leading-5 text-muted" lang={lang}>
          {message}
        </pre>
        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={copyMessage}>{t('receive.copy_msg')}</Button>
          <a
            href={`sms:?&body=${encodeURIComponent(message)}`}
            onClick={() => opened('SMS')}
            className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line/10 bg-surface2 px-4 text-sm font-semibold transition active:scale-[0.98]"
          >
            <MessageSquare className="size-4" aria-hidden="true" /> {t('receive.sms')}
          </a>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => opened('WhatsApp')}
            className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line/10 bg-surface2 px-4 text-sm font-semibold transition active:scale-[0.98]"
          >
            <MessageCircle className="size-4" aria-hidden="true" /> {t('receive.whatsapp')}
          </a>
          {typeof navigator.share === 'function' && (
            <Button
              variant="soft"
              onClick={() => {
                void navigator
                  .share({ title: 'বাংলা Pocket', text: message })
                  .then(() => toast.success(t('receive.opened', { app: t('receive.share_btn') })))
                  .catch(() => undefined)
              }}
            >
              <Share2 className="size-4" aria-hidden="true" /> {t('receive.share_btn')}
            </Button>
          )}
        </div>
      </section>

      <ScanSheet
        open={scanning}
        onClose={() => setScanning(false)}
        onResult={(target) => {
          setScanning(false)
          onScanned(target)
        }}
      />
    </div>
  )
}
