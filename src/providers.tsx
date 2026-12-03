import type { ReactNode } from 'react'
import { ConnectKitProvider } from 'connectkit'
import { Toaster } from 'sonner'
import { MotionConfig } from 'framer-motion'
import { PrefsProvider, usePrefs } from '@/i18n/prefs'
import { getTheme } from '@/lib/themes'
import { ClickFx } from '@/components/ClickFx'
import { Fx3D } from '@/components/Fx3D'
import { PerfGuard } from '@/components/PerfGuard'
import { WalletPickerProvider } from '@/components/WalletPicker'

function Themed({ children }: { children: ReactNode }) {
  const { theme, lang, colorTheme } = usePrefs()
  const dark = theme === 'dark'
  const info = getTheme(colorTheme)
  return (
    <ConnectKitProvider
      mode={theme}
      customTheme={{
        '--ck-font-family': lang === 'bn' ? "'Hind Siliguri', sans-serif" : "'DM Sans', sans-serif",
        '--ck-accent-color': info.primary,
        '--ck-accent-text-color': '#ffffff',
        '--ck-primary-button-background': dark ? '#2a111d' : '#fdf2f8',
        '--ck-body-background': dark ? info.bgNight : '#ffffff',
        '--ck-body-color': dark ? '#fff1f7' : '#1f1219',
        '--ck-body-color-muted': dark ? '#d3a5bb' : '#755566',
        '--ck-border-radius': '20px',
      }}
    >
      <MotionConfig reducedMotion="user">
        <WalletPickerProvider>{children}</WalletPickerProvider>
      </MotionConfig>
      <PerfGuard />
      <Fx3D />
      <ClickFx />
      <Toaster position="top-center" theme={theme} />
    </ConnectKitProvider>
  )
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <PrefsProvider>
      <Themed>{children}</Themed>
    </PrefsProvider>
  )
}
