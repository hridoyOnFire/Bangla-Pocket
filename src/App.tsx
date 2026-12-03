import { lazy, Suspense, useState } from 'react'
import { usePrefs } from '@/i18n/prefs'
import { shortAddress } from '@/lib/data'
import { parsePaymentInput } from '@/lib/payment-link'
import { Home } from '@/components/Home'
import { PageTransition } from '@/components/PageTransition'
import { NetworkBanner } from '@/components/NetworkBanner'
import { RequestScreen } from '@/components/RequestScreen'
import { SendScreen, type Prefill } from '@/components/SendScreen'
import { Shell, type Tab } from '@/components/Shell'
import { Button, Notice } from '@/components/ui'

// Heavier tabs load on demand so the first screen is quick to open.
const ActivityScreen = lazy(() => import('@/components/ActivityScreen').then((m) => ({ default: m.ActivityScreen })))
const GiftScreen = lazy(() => import('@/components/GiftScreen').then((m) => ({ default: m.GiftScreen })))
const BatchScreen = lazy(() => import('@/components/BatchScreen').then((m) => ({ default: m.BatchScreen })))
const ConvertScreen = lazy(() => import('@/components/ConvertScreen').then((m) => ({ default: m.ConvertScreen })))
const MeScreen = lazy(() => import('@/components/MeScreen').then((m) => ({ default: m.MeScreen })))
const ReceiveScreen = lazy(() => import('@/components/ReceiveScreen').then((m) => ({ default: m.ReceiveScreen })))
const ScanScreen = lazy(() => import('@/components/ScanScreen').then((m) => ({ default: m.ScanScreen })))
const SplitScreen = lazy(() => import('@/components/SplitScreen').then((m) => ({ default: m.SplitScreen })))

/** Reads a shared payment request (?to=&amount=&note=) from the page the visitor opened. */
const TAB_ORDER = ['home', 'send', 'receive', 'request', 'gift', 'swap', 'batch', 'activity', 'me', 'scan', 'split'] as const

function readIncoming(): Prefill | undefined {
  const target = parsePaymentInput(window.location.href)
  return target ? { ...target, shared: true } : undefined
}

export default function App() {
  const { t } = usePrefs()
  const [incoming, setIncoming] = useState<Prefill | undefined>(readIncoming)
  const [tab, setTab] = useState<Tab>(incoming ? 'send' : 'home')
  // Bumped to remount the send form after a payment or when a new request opens.
  const [sendKey, setSendKey] = useState(0)
  const [requestAmount, setRequestAmount] = useState<string>()
  const [requestNote, setRequestNote] = useState<string>()
  const [receiveNote, setReceiveNote] = useState<string>()

  const openSend = (target: Prefill) => {
    setIncoming(target)
    setSendKey((k) => k + 1)
    setTab('send')
  }

  const goTab = (next: Tab) => {
    if (next !== 'request') {
      setRequestAmount(undefined)
      setRequestNote(undefined)
    }
    if (next !== 'receive') setReceiveNote(undefined)
    setTab(next)
  }

  const dismissIncoming = () => {
    setIncoming(undefined)
    setSendKey((k) => k + 1)
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }

  return (
    <Shell tab={tab} onTab={goTab}>
      <NetworkBanner tab={tab} />
      <PageTransition pageKey={tab} order={TAB_ORDER}>
        <Suspense fallback={<div className="card h-48 animate-pulse" aria-hidden="true" />}>
          {tab === 'home' && (
            <Home
              onTab={goTab}
              onFriend={(handle) => openSend({ to: `@${handle}` })}
              onFriendRequest={(name) => {
                setRequestAmount(undefined)
                setRequestNote(t('orbit.request_note', { name }))
                setTab('request')
              }}
              onFriendReceive={(name) => {
                setReceiveNote(t('orbit.request_note', { name }))
                setTab('receive')
              }}
            />
          )}
          {tab === 'send' && (
            <div className="space-y-3">
              {incoming?.shared && incoming.to && (
                <Notice tone="info" title={t('incoming.title')}>
                  <p>{t('incoming.body')}</p>
                  <p className="num mt-1 font-mono text-xs">{shortAddress(incoming.to)}</p>
                  <Button variant="ghost" className="mt-1 min-h-11 px-0 text-xs" onClick={dismissIncoming}>
                    {t('incoming.dismiss')}
                  </Button>
                </Notice>
              )}
              <SendScreen key={sendKey} prefill={incoming} onSent={dismissIncoming} />
            </div>
          )}
          {tab === 'request' && <RequestScreen key={`${requestAmount ?? ''}|${requestNote ?? ''}`} prefillAmount={requestAmount} prefillNote={requestNote} />}
          {tab === 'swap' && (
            <ConvertScreen
              onBack={() => setTab('home')}
              onSend={(amount) => openSend({ amount })}
              onRequest={(amount) => {
                setRequestAmount(amount)
                setTab('request')
              }}
            />
          )}
          {tab === 'receive' && <ReceiveScreen key={receiveNote ?? 'none'} prefillNote={receiveNote} onScanned={(target) => openSend({ ...target, shared: true })} />}
          {tab === 'gift' && <GiftScreen />}
          {tab === 'batch' && <BatchScreen />}
          {tab === 'activity' && <ActivityScreen />}
          {tab === 'scan' && <ScanScreen onResult={(target) => openSend({ ...target, shared: true })} onBack={() => setTab('home')} />}
          {tab === 'split' && <SplitScreen onBack={() => setTab('home')} onPay={openSend} />}
          {tab === 'me' && <MeScreen />}
        </Suspense>
      </PageTransition>
    </Shell>
  )
}
