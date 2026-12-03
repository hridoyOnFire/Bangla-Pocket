import type { DictKey } from '@/i18n/en'

export type ColorTheme = 'pink' | 'green' | 'blue' | 'orange'

export interface ThemeInfo {
  id: ColorTheme
  label: DictKey
  /** Wallet-card gradient, shown on the swatch. */
  gradient: string
  /** Primary, secondary and highlight dots for the swatch. */
  dots: [string, string, string]
  /** Primary brand colour (used by the wallet-connect pop-up). */
  primary: string
  /** Page background in Night and Day, used for the browser theme colour. */
  bgNight: string
  bgDay: string
}

export const THEMES: ThemeInfo[] = [
  {
    id: 'pink',
    label: 'theme.pink',
    gradient: 'linear-gradient(135deg, #e2136e 0%, #b80a56 55%, #88063f 100%)',
    dots: ['#E2136E', '#FF4D94', '#F59E0B'],
    primary: '#e2136e',
    bgNight: '#11070c',
    bgDay: '#fff6fa',
  },
  {
    id: 'green',
    label: 'theme.green',
    gradient: 'linear-gradient(135deg, #059669 0%, #047857 55%, #064e3b 100%)',
    dots: ['#059669', '#10B981', '#0D9488'],
    primary: '#059669',
    bgNight: '#05120e',
    bgDay: '#f0fdf7',
  },
  {
    id: 'blue',
    label: 'theme.blue',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 52%, #312e81 100%)',
    dots: ['#2563EB', '#0EA5E9', '#4F46E5'],
    primary: '#2563eb',
    bgNight: '#060b1a',
    bgDay: '#eff6ff',
  },
  {
    id: 'orange',
    label: 'theme.orange',
    gradient: 'linear-gradient(135deg, #ea580c 0%, #c2410c 55%, #7c2d12 100%)',
    dots: ['#EA580C', '#F97316', '#F59E0B'],
    primary: '#ea580c',
    bgNight: '#140a04',
    bgDay: '#fff7ed',
  },
]

export function getTheme(id: ColorTheme): ThemeInfo {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}

export function isColorTheme(value: string | null): value is ColorTheme {
  return value === 'pink' || value === 'green' || value === 'blue' || value === 'orange'
}
