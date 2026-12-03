import { useState } from 'react'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import type { DictKey } from '@/i18n/en'
import { ARC_CHAIN_ID } from '@/config'
import { fmtDate } from '@/lib/format'
import { saveTicket, ticketStore } from '@/lib/data'
import { useStore } from '@/lib/store'
import { requireChain } from '@/onchain-facts'
import { CopyButton, Button, Notice, Segmented, Sheet } from './ui'

type View = 'faq' | 'help' | 'ticket'

const FAQ: [DictKey, DictKey][] = [
  ['support.q1', 'support.a1'],
  ['support.q2', 'support.a2'],
  ['support.q3', 'support.a3'],
  ['support.q4', 'support.a4'],
  ['support.q5', 'support.a5'],
]

const TIPS: DictKey[] = ['support.tip1', 'support.tip2', 'support.tip3', 'support.tip4', 'support.tip5']

const TOPICS: { value: string; label: DictKey }[] = [
  { value: 'payment', label: 'support.topic_payment' },
  { value: 'wallet', label: 'support.topic_wallet' },
  { value: 'gift', label: 'support.topic_gift' },
  { value: 'batch', label: 'support.topic_batch' },
  { value: 'other', label: 'support.topic_other' },
]

function Faq() {
  const { t } = usePrefs()
  return (
    <div className="space-y-2">
      {FAQ.map(([q, a]) => (
        <details key={q} className="card-inner group p-4">
          <summary className="focus-ring cursor-pointer list-none text-sm font-bold marker:hidden">{t(q)}</summary>
          <p className="mt-2 text-sm text-muted text-pretty">{t(a)}</p>
        </details>
      ))}
      <a
        href="https://faucet.circle.com"
        target="_blank"
        rel="noopener noreferrer"
        className="focus-ring inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-accent"
      >
        {t('support.faucet')} <ExternalLink className="size-4" />
      </a>
    </div>
  )
}

function Help() {
  const { t } = usePrefs()
  const chain = requireChain(ARC_CHAIN_ID)
  const rows: [string, string][] = [
    [t('support.net_name'), chain.name],
    [t('support.net_id'), String(chain.chainId)],
    [t('support.net_rpc'), chain.rpcUrls[0]],
    [t('support.net_symbol'), chain.nativeCurrency.symbol],
    [t('support.net_explorer'), chain.explorerBase],
  ]
  return (
    <div className="space-y-3">
      <div className="card-inner p-4">
        <p className="text-sm font-bold">{t('support.net_title')}</p>
        <dl className="mt-2 divide-y divide-line/10">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-2 text-sm">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="num flex min-w-0 items-center gap-1 font-semibold">
                <span className="break-all text-right font-mono text-xs">{value}</span>
                <CopyButton value={value} className="!min-h-9 shrink-0 !px-2" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <ul className="space-y-2">
        {TIPS.map((tip) => (
          <li key={tip} className="card-inner p-3.5 text-sm text-pretty">
            {t(tip)}
          </li>
        ))}
      </ul>
    </div>
  )
}

function TicketForm() {
  const { t, lang } = usePrefs()
  const tickets = useStore(ticketStore)
  const [topic, setTopic] = useState('payment')
  const [message, setMessage] = useState('')
  const [txHash, setTxHash] = useState('')
  const txOk = !txHash.trim() || /^0x[0-9a-fA-F]{64}$/.test(txHash.trim())

  const submit = () => {
    const id = `LO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
    saveTicket({ id, topic, message: message.trim(), txHash: txHash.trim() || undefined, ts: Date.now() })
    toast.success(t('support.done', { id }))
    setMessage('')
    setTxHash('')
  }

  return (
    <div className="space-y-3">
      <div className="card-inner p-4">
        <label htmlFor="ticket-topic" className="eyebrow">
          {t('support.topic')}
        </label>
        <select
          id="ticket-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="focus-ring mt-1 min-h-11 w-full rounded-xl bg-surface2 px-3 text-sm outline-none"
        >
          {TOPICS.map((item) => (
            <option key={item.value} value={item.value}>
              {t(item.label)}
            </option>
          ))}
        </select>
      </div>
      <div className="card-inner p-4">
        <label htmlFor="ticket-message" className="eyebrow">
          {t('support.message')}
        </label>
        <textarea
          id="ticket-message"
          rows={4}
          maxLength={600}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="mt-1 w-full resize-none bg-transparent text-sm outline-none"
        />
      </div>
      <div className="card-inner p-4">
        <label htmlFor="ticket-tx" className="eyebrow">
          {t('support.tx')}
        </label>
        <input
          id="ticket-tx"
          value={txHash}
          onChange={(e) => setTxHash(e.target.value)}
          placeholder="0x…"
          aria-invalid={!txOk}
          autoCapitalize="off"
          spellCheck={false}
          className="num mt-1 min-h-11 w-full bg-transparent font-mono text-xs outline-none placeholder:text-muted/40"
        />
      </div>
      <Notice>{t('support.local')}</Notice>
      <Button className="w-full" disabled={!message.trim() || !txOk} onClick={submit}>
        {t('support.submit')}
      </Button>
      {tickets.length > 0 && (
        <div>
          <p className="eyebrow mb-1 px-1">{t('support.recent')}</p>
          <ul className="divide-y divide-line/10">
            {tickets.slice(0, 5).map((ticket) => (
              <li key={ticket.id} className="py-2.5 text-sm">
                <p className="flex items-center justify-between gap-2 font-semibold">
                  <span className="num">{ticket.id}</span>
                  <span className="text-xs font-normal text-muted">{fmtDate(ticket.ts, lang)}</span>
                </p>
                <p className="truncate text-xs text-muted">{ticket.message}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function SupportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = usePrefs()
  const [view, setView] = useState<View>('faq')
  return (
    <Sheet open={open} onClose={onClose} title={t('support.title')}>
      {open && (
        <div className="space-y-4">
          <h2 className="display text-2xl text-balance">{t('support.title')}</h2>
          <Segmented
            label={t('support.title')}
            value={view}
            onChange={setView}
            options={[
              { value: 'faq', label: t('support.faq') },
              { value: 'help', label: t('support.help') },
              { value: 'ticket', label: t('support.ticket') },
            ]}
          />
          {view === 'faq' && <Faq />}
          {view === 'help' && <Help />}
          {view === 'ticket' && <TicketForm />}
        </div>
      )}
    </Sheet>
  )
}
