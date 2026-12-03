import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Camera, ImageUp } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { parsePaymentInput, type PaymentTarget } from '@/lib/payment-link'
import { ScreenHeader } from './ScreenHeader'
import { Button, Notice, Sheet } from './ui'

type CameraState = 'idle' | 'on' | 'denied'

let scratch: HTMLCanvasElement | undefined
const SCAN_INTERVAL_MS = 140

function decode(source: CanvasImageSource, width: number, height: number): string | undefined {
  const scale = Math.min(1, 560 / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const canvas = (scratch ??= document.createElement('canvas'))
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  ctx.drawImage(source, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h)
  return jsQR(data.data, w, h)?.data
}

/** Camera, photo and paste scanner. Used full screen and inside the Receive modal. */
export function ScannerBody({ onResult }: { onResult: (target: PaymentTarget) => void }) {
  const { t } = usePrefs()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef(0)
  const lastBadRef = useRef('')
  const lastScanRef = useRef(0)
  const [camera, setCamera] = useState<CameraState>('idle')
  const [error, setError] = useState<string>()
  const [pasted, setPasted] = useState('')

  const stop = useCallback(() => {
    cancelAnimationFrame(frameRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  useEffect(() => stop, [stop])

  const handleText = useCallback(
    (text: string) => {
      const target = parsePaymentInput(text)
      if (!target) {
        setError(t('scan.invalid'))
        return false
      }
      stop()
      onResult(target)
      return true
    },
    [onResult, stop, t],
  )

  const start = async () => {
    setError(undefined)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setCamera('on')
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      await video.play()
      lastBadRef.current = ''
      lastScanRef.current = 0
      const tick = (now: number) => {
        if (!streamRef.current) return
        // Look for a code about seven times a second, and not at all while the tab is hidden.
        if (now - lastScanRef.current >= SCAN_INTERVAL_MS && !document.hidden && video.readyState >= 2 && video.videoWidth > 0) {
          lastScanRef.current = now
          const text = decode(video, video.videoWidth, video.videoHeight)
          if (text && text !== lastBadRef.current && handleText(text)) return
          if (text) lastBadRef.current = text
        }
        frameRef.current = requestAnimationFrame(tick)
      }
      frameRef.current = requestAnimationFrame(tick)
    } catch {
      stop()
      setCamera('denied')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(undefined)
    try {
      const bitmap = await createImageBitmap(file)
      const text = decode(bitmap, bitmap.width, bitmap.height)
      bitmap.close()
      if (!text) setError(t('scan.no_qr'))
      else handleText(text)
    } catch {
      setError(t('scan.no_qr'))
    }
  }

  return (
    <div className="space-y-3">
      <section className="space-y-3">
        <div className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-3xl bg-surface2">
          <video ref={videoRef} playsInline muted className={camera === 'on' ? 'size-full object-cover' : 'hidden'} />
          {camera === 'on' && (
            <div className="pointer-events-none absolute inset-8 rounded-3xl border-2 border-lime/80" aria-hidden="true" />
          )}
          {camera !== 'on' && (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <Camera className="size-10 text-muted" aria-hidden="true" />
              <p className="max-w-[26ch] text-sm text-muted text-pretty">{t('scan.hint')}</p>
              <Button onClick={() => void start()}>{t('scan.start')}</Button>
            </div>
          )}
        </div>

        {camera === 'denied' && <Notice tone="warn">{t('scan.denied')}</Notice>}
        {error && (
          <p role="alert" className="text-sm text-coral">
            {error}
          </p>
        )}

        <label className="focus-within:ring-2 focus-within:ring-lime flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line/10 bg-surface2 text-sm font-semibold">
          <ImageUp className="size-4" aria-hidden="true" />
          {t('scan.upload')}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>

        <div className="card-inner p-4">
          <label htmlFor="scan-paste" className="eyebrow">
            {t('scan.paste')}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="scan-paste"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              autoCapitalize="off"
              spellCheck={false}
              className="num min-h-11 min-w-0 flex-1 bg-transparent font-mono text-xs outline-none"
              placeholder="0x… / https://…"
            />
            <Button className="min-h-11" disabled={!pasted.trim()} onClick={() => handleText(pasted)}>
              {t('scan.go')}
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}

export function ScanScreen({ onResult, onBack }: { onResult: (target: PaymentTarget) => void; onBack: () => void }) {
  const { t } = usePrefs()
  return (
    <div className="space-y-3">
      <ScreenHeader title={t('scan.title')} onBack={onBack} />
      <div className="card p-4">
        <ScannerBody onResult={onResult} />
      </div>
    </div>
  )
}

export function ScanSheet({
  open,
  onClose,
  onResult,
}: {
  open: boolean
  onClose: () => void
  onResult: (target: PaymentTarget) => void
}) {
  const { t } = usePrefs()
  return (
    <Sheet open={open} onClose={onClose} title={t('scan.title')}>
      {open && (
        <div className="space-y-3">
          <h2 className="display text-2xl text-balance">{t('scan.title')}</h2>
          <ScannerBody onResult={onResult} />
        </div>
      )}
    </Sheet>
  )
}
