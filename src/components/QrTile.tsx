import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** Renders a QR code on a white tile so it scans in both themes. */
export function QrTile({ value, size = 208, label }: { value: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string>()

  useEffect(() => {
    let live = true
    QRCode.toDataURL(value, { margin: 1, width: size * 2, errorCorrectionLevel: 'M', color: { dark: '#1f1219', light: '#ffffff' } })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(undefined))
    return () => {
      live = false
    }
  }, [value, size])

  return (
    <div className="mx-auto grid place-items-center rounded-3xl bg-white p-3" style={{ width: size + 24, height: size + 24 }}>
      {src ? (
        <img src={src} alt={label} width={size} height={size} />
      ) : (
        <div className="animate-pulse rounded-xl bg-neutral-200" style={{ width: size, height: size }} />
      )}
    </div>
  )
}
