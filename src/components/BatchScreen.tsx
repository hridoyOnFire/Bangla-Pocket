import { useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { CircleAlert, CircleCheck, CircleMinus, Download, FileSpreadsheet, ImageUp, Loader2, Plus, ScanText, Trash2, TriangleAlert } from 'lucide-react'
import clsx from 'clsx'
import { usePrefs } from '@/i18n/prefs'
import type { DictKey } from '@/i18n/en'
import { USDC_DECIMALS, useUsdcBalance } from '@/hooks/useUsdc'
import { BATCH_ADDRESS, MAX_BATCH, SAMPLE_CSV, checkRows, newRow, parseAnyRows, parseCsv, type BatchRow, type RowStatus } from '@/lib/batch'
import { downloadCsv } from '@/lib/csv'
import { contactsStore, findContact, hasPaidBefore, sentStore } from '@/lib/data'
import { fmtUsdc } from '@/lib/format'
import { ocrImage } from '@/lib/ocr'
import { useStore } from '@/lib/store'
import { Amount } from '@/onchain-money'
import { BatchReviewSheet, type BatchPayment } from './BatchReviewSheet'
import { ConnectCard } from './Shell'
import { Button, Notice } from './ui'

const BADGES: Record<RowStatus, { label: DictKey; tone: string; icon: typeof CircleCheck }> = {
  ok: { label: 'batch.status_ok', tone: 'tint-lime text-accent', icon: CircleCheck },
  invalid_wallet: { label: 'batch.status_invalid_wallet', tone: 'bg-coral/15 border border-coral/50 text-coral', icon: CircleAlert },
  invalid_amount: { label: 'batch.status_amount', tone: 'bg-coral/15 border border-coral/50 text-coral', icon: CircleAlert },
  self: { label: 'batch.status_self', tone: 'bg-coral/15 border border-coral/50 text-coral', icon: CircleAlert },
  duplicate: { label: 'batch.status_dup', tone: 'tint-sun text-sun', icon: TriangleAlert },
  skipped: { label: 'batch.status_skipped', tone: 'bg-surface2/70 border border-line/10 text-muted', icon: CircleMinus },
}

function FileButton({ icon: Icon, label, accept, capture, onFile }: { icon: typeof Download; label: string; accept: string; capture?: boolean; onFile: (file: File) => void }) {
  return (
    <label className="focus-within:ring-2 focus-within:ring-lime flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line/10 bg-surface2/70 px-3 text-center text-xs font-bold transition hover:brightness-125 active:scale-[0.98]">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
      <input
        type="file"
        accept={accept}
        capture={capture ? 'environment' : undefined}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

export function BatchScreen() {
  const { t } = usePrefs()
  const { address, isConnected } = useAccount()
  const { amount: balance } = useUsdcBalance(address)
  const contacts = useStore(contactsStore)
  const sent = useStore(sentStore)
  const [rows, setRows] = useState<BatchRow[]>([])
  const [blockDup, setBlockDup] = useState(true)
  const [pasted, setPasted] = useState('')
  const [ocrBusy, setOcrBusy] = useState(false)
  const [notice, setNotice] = useState<'none' | 'ocr_hint' | 'ocr_fail' | 'no_rows'>('none')
  const [ack, setAck] = useState(false)
  const [saveContacts, setSaveContacts] = useState(false)
  const [reviewing, setReviewing] = useState(false)

  const checks = useMemo(() => checkRows(rows, address, blockDup), [rows, address, blockDup])
  const payments = useMemo<BatchPayment[]>(
    () =>
      rows.flatMap((row, i) => {
        const c = checks[i]
        return c?.payable && c.address && c.amount ? [{ name: row.name.trim(), address: c.address, amount: c.amount }] : []
      }),
    [rows, checks],
  )
  const total = useMemo(() => Amount.sum(payments.map((p) => p.amount), USDC_DECIMALS), [payments])
  const newWallets = address
    ? payments.filter((p) => !findContact(contacts, p.address) && !hasPaidBefore(sent, address, p.address)).length
    : 0
  const dupCount = checks.filter((c) => c.dupe).length
  const overBalance = !!balance && total.gt(balance)
  const tooMany = payments.length > MAX_BATCH

  if (!isConnected || !address) return <ConnectCard />
  if (!BATCH_ADDRESS) return <Notice tone="warn">{t('batch.not_configured')}</Notice>

  const addRows = (added: BatchRow[]) => {
    setNotice(added.length === 0 ? 'no_rows' : 'none')
    setAck(false)
    if (added.length > 0) setRows((prev) => [...prev, ...added])
  }
  const update = (id: string, patch: Partial<BatchRow>) => {
    setAck(false)
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }
  const onCsv = (file: File) => void file.text().then((text) => addRows(parseCsv(text)))
  const onPhoto = (file: File) => {
    setOcrBusy(true)
    setNotice('none')
    ocrImage(file)
      .then((text) => {
        const parsed = parseAnyRows(text)
        addRows(parsed)
        if (parsed.length > 0) setNotice('ocr_hint')
      })
      .catch(() => setNotice('ocr_fail'))
      .finally(() => setOcrBusy(false))
  }
  const needsAck = newWallets > 0 && !ack
  const ready = payments.length > 0 && !tooMany && !overBalance && !needsAck

  return (
    <div className="space-y-3">
      <h1 className="display px-1 text-3xl">{t('batch.title')}</h1>
      <p className="px-1 text-sm text-muted text-pretty">{t('batch.intro')}</p>

      <section className="card space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2.5">
          <FileButton icon={FileSpreadsheet} label={t('batch.csv')} accept=".csv,text/csv,text/plain" onFile={onCsv} />
          <button
            onClick={() => downloadCsv('lenden-orbit-batch-sample.csv', SAMPLE_CSV)}
            className="focus-ring flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line/10 bg-surface2/70 px-3 text-center text-xs font-bold transition hover:brightness-125 active:scale-[0.98]"
          >
            <Download className="size-4 shrink-0" aria-hidden="true" /> {t('batch.sample')}
          </button>
          <FileButton icon={ScanText} label={t('batch.scan')} accept="image/*" capture onFile={onPhoto} />
          <FileButton icon={ImageUp} label={t('batch.upload_photo')} accept="image/*" onFile={onPhoto} />
        </div>

        {ocrBusy && (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t('batch.ocr_running')}
          </p>
        )}
        {notice === 'ocr_hint' && <Notice>{t('batch.ocr_hint')}</Notice>}
        {notice === 'ocr_fail' && <Notice tone="warn">{t('batch.ocr_fail')}</Notice>}
        {notice === 'no_rows' && <Notice tone="warn">{t('batch.parse_none')}</Notice>}

        <div className="card-inner p-4">
          <label htmlFor="batch-paste" className="eyebrow">
            {t('batch.paste')}
          </label>
          <textarea
            id="batch-paste"
            rows={3}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            spellCheck={false}
            placeholder="Name, 0x…, 2.50"
            className="num mt-1 w-full resize-y bg-transparent font-mono text-xs outline-none placeholder:text-muted/40"
          />
          <Button
            variant="soft"
            className="mt-1 min-h-11 w-full text-xs"
            disabled={!pasted.trim()}
            onClick={() => {
              addRows(parseAnyRows(pasted))
              setPasted('')
            }}
          >
            {t('batch.paste_btn')}
          </Button>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="card space-y-3 p-4">
          <div className="card-inner flex items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-sm font-bold">{t('batch.block_dup')}</p>
              <p className="text-xs text-muted">{t('batch.block_dup_note')}</p>
            </div>
            <button
              role="switch"
              aria-checked={blockDup}
              aria-label={t('batch.block_dup')}
              onClick={() => setBlockDup((v) => !v)}
              className={clsx('focus-ring relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition', blockDup ? 'bg-lime' : 'bg-surface2')}
            >
              <span className={clsx('absolute top-0.5 size-6 rounded-full bg-white shadow transition-all', blockDup ? 'left-[22px]' : 'left-0.5')} />
            </button>
          </div>

          {dupCount > 0 && !blockDup && <Notice tone="warn">{t('batch.status_dup')}</Notice>}

          <ul className="space-y-2.5">
            {rows.map((row, i) => {
              const check = checks[i]
              const badge = BADGES[check.status]
              const bad = check.status === 'invalid_wallet' || check.status === 'invalid_amount' || check.status === 'self'
              return (
                <li key={row.id} className={clsx('rounded-2xl border p-3', bad ? 'border-coral/50 bg-coral/10' : 'border-line/10 bg-surface2/40', check.status === 'skipped' && 'opacity-60')}>
                  <div className="grid gap-2 sm:grid-cols-[1fr_2fr_7rem]">
                    <input
                      value={row.name}
                      onChange={(e) => update(row.id, { name: e.target.value.slice(0, 40) })}
                      placeholder={t('batch.col_name')}
                      aria-label={t('batch.col_name')}
                      className="focus-ring min-h-11 rounded-xl border border-line/10 bg-surface/60 px-3 text-sm outline-none"
                    />
                    <input
                      value={row.wallet}
                      onChange={(e) => update(row.id, { wallet: e.target.value })}
                      placeholder={t('batch.col_wallet')}
                      aria-label={t('batch.col_wallet')}
                      aria-invalid={check.status === 'invalid_wallet'}
                      autoCapitalize="off"
                      spellCheck={false}
                      className="focus-ring num min-h-11 rounded-xl border border-line/10 bg-surface/60 px-3 font-mono text-xs outline-none"
                    />
                    <input
                      value={row.amount}
                      inputMode="decimal"
                      onChange={(e) => {
                        const next = e.target.value.replace(',', '.')
                        if (/^\d*\.?\d*$/.test(next)) update(row.id, { amount: next })
                      }}
                      placeholder={t('batch.col_amount')}
                      aria-label={t('batch.col_amount')}
                      aria-invalid={check.status === 'invalid_amount'}
                      className="focus-ring num min-h-11 rounded-xl border border-line/10 bg-surface/60 px-3 text-sm outline-none"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold', badge.tone)}>
                      <badge.icon className="size-3.5" aria-hidden="true" />
                      {t(badge.label)}
                    </span>
                    <button
                      onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                      aria-label={t('common.remove')}
                      className="focus-ring grid size-11 place-items-center rounded-full text-muted hover:text-coral"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  {check.dupe && check.status !== 'duplicate' && check.status !== 'skipped' && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-sun">
                      <TriangleAlert className="size-3.5" aria-hidden="true" /> {t('batch.status_dup')}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="flex gap-2">
            <Button variant="soft" className="min-h-11 flex-1 text-xs" onClick={() => setRows((prev) => [...prev, newRow()])}>
              <Plus className="size-4" /> {t('batch.add_row')}
            </Button>
            <Button variant="ghost" className="min-h-11 text-xs text-coral" onClick={() => setRows([])}>
              {t('batch.clear')}
            </Button>
          </div>
        </section>
      )}

      {rows.length > 0 && (
        <section className="hero space-y-3 p-5">
          <p className="eyebrow">{t('batch.summary_total')}</p>
          <p className="display num text-4xl">
            {fmtUsdc(total)} <span className="text-base font-semibold text-muted">USDC</span>
          </p>
          <p className="text-sm font-semibold">{t('batch.summary_count', { n: String(payments.length) })}</p>
          {overBalance && <Notice tone="warn">{t('send.err_balance')}</Notice>}
          {tooMany && <Notice tone="warn">{t('batch.too_many')}</Notice>}
          {newWallets > 0 && (
            <div className="space-y-1 rounded-2xl border border-sun/40 bg-sun/10 p-3.5">
              <p className="text-sm font-semibold">{t('batch.new_wallets', { n: String(newWallets) })}</p>
              <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="size-5 accent-[rgb(var(--sun))]" />
                {t('batch.new_check')}
              </label>
            </div>
          )}
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={saveContacts} onChange={(e) => setSaveContacts(e.target.checked)} className="size-5 accent-[rgb(var(--lime))]" />
            {t('batch.save_contacts')}
          </label>
          <Button className="w-full" disabled={!ready} onClick={() => setReviewing(true)}>
            {t('batch.pay', { n: String(payments.length) })}
          </Button>
        </section>
      )}

      <BatchReviewSheet
        open={reviewing}
        payments={payments}
        total={total}
        saveContacts={saveContacts}
        onClose={() => setReviewing(false)}
        onDone={() => {
          setReviewing(false)
          setRows([])
          setAck(false)
        }}
      />
    </div>
  )
}
