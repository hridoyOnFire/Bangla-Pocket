import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, type DictKey } from './en'
import { bn } from './bn'
import { getTheme, isColorTheme, type ColorTheme } from '@/lib/themes'

export type Lang = 'en' | 'bn'
export type Theme = 'dark' | 'light'

interface Prefs {
  lang: Lang
  theme: Theme
  setLang: (lang: Lang) => void
  setTheme: (theme: Theme) => void
  colorTheme: ColorTheme
  setColorTheme: (theme: ColorTheme) => void
  t: (key: DictKey, vars?: Record<string, string>) => string
}

const PrefsContext = createContext<Prefs | null>(null)
const LANG_KEY = 'orbit.lang'
const THEME_KEY = 'orbit.theme'
const COLOR_KEY = 'orbit.color'

function readColor(): ColorTheme {
  try {
    const saved = localStorage.getItem(COLOR_KEY)
    if (isColorTheme(saved)) return saved
  } catch {
    /* storage unavailable */
  }
  return 'pink'
}

function readLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'en' || saved === 'bn') return saved
  } catch {
    /* storage unavailable */
  }
  return 'bn'
}

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    /* storage unavailable */
  }
  return 'light'
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang)
  const [theme, setThemeState] = useState<Theme>(readTheme)
  const [colorTheme, setColorThemeState] = useState<ColorTheme>(readColor)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.color = colorTheme
    const info = getTheme(colorTheme)
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', theme === 'dark' ? info.bgNight : info.bgDay)
  }, [lang, theme, colorTheme])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(LANG_KEY, next)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const setColorTheme = useCallback((next: ColorTheme) => {
    setColorThemeState(next)
    try {
      localStorage.setItem(COLOR_KEY, next)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const t = useCallback(
    (key: DictKey, vars?: Record<string, string>) => {
      let text: string = (lang === 'bn' ? bn : en)[key]
      if (vars) for (const [name, value] of Object.entries(vars)) text = text.replace(`{${name}}`, value)
      return text
    },
    [lang],
  )

  const value = useMemo(
    () => ({ lang, theme, setLang, setTheme, colorTheme, setColorTheme, t }),
    [lang, theme, setLang, setTheme, colorTheme, setColorTheme, t],
  )
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider')
  return ctx
}
