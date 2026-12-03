import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Check, ChevronRight, Gamepad2, Globe, LifeBuoy, MessageSquareHeart, Moon, Palette, Sun, Volume2, VolumeX, X } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { THEMES } from '@/lib/themes'
import { playClick, soundStore, unlockAudio } from '@/lib/sfx'
import { useStore } from '@/lib/store'
import { OrbitMark, Segmented } from './ui'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <p className="eyebrow px-1">{title}</p>
      {children}
    </section>
  )
}

export function MenuDrawer({
  open,
  onClose,
  onFeedback,
  onSupport,
  onGames,
}: {
  open: boolean
  onClose: () => void
  onFeedback: () => void
  onSupport: () => void
  onGames: () => void
}) {
  const { t, lang, setLang, theme, setTheme, colorTheme, setColorTheme } = usePrefs()
  const closeRef = useRef<HTMLButtonElement>(null)
  const sound = useStore(soundStore)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label={t('common.close')} className="no-press absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={t('menu.title')}
            className="glass-panel absolute inset-y-0 right-0 flex w-[min(90vw,380px)] flex-col !rounded-none !rounded-l-[32px] !bg-surface/90"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 38 }}
          >
            <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
              <div className="flex items-center gap-2.5">
                <OrbitMark size={32} />
                <h2 className="display text-xl">{t('menu.title')}</h2>
              </div>
              <button
                ref={closeRef}
                onClick={onClose}
                aria-label={t('common.close')}
                className="focus-ring glass-panel grid size-11 place-items-center !rounded-xl hover:brightness-125"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 pb-6">
              <Section title={t('menu.appearance')}>
                <div className="card-inner space-y-2 p-4">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    {theme === 'dark' ? <Moon className="size-4 text-sky" /> : <Sun className="size-4 text-sun" />}
                    {t('menu.mode')}
                  </p>
                  <Segmented
                    label={t('menu.mode')}
                    value={theme}
                    onChange={(next) => {
                      setTheme(next)
                      toast(next === 'dark' ? t('toast.mode_night') : t('toast.mode_day'))
                    }}
                    options={[
                      { value: 'light', label: t('menu.day') },
                      { value: 'dark', label: t('menu.night') },
                    ]}
                  />
                </div>

                <div className="card-inner space-y-3 p-4">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <Palette className="size-4 text-accent" /> {t('menu.card_theme')}
                  </p>
                  <div role="radiogroup" aria-label={t('menu.card_theme')} className="grid grid-cols-2 gap-2.5">
                    {THEMES.map((info) => {
                      const active = colorTheme === info.id
                      return (
                        <button
                          key={info.id}
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setColorTheme(info.id)
                            toast(t('toast.theme', { name: t(info.label) }))
                          }}
                          className={clsx(
                            'focus-ring overflow-hidden rounded-2xl border bg-surface/60 text-left transition active:scale-[0.97]',
                            active ? 'border-transparent' : 'border-line/10 hover:border-line/25',
                          )}
                          style={active ? { boxShadow: `0 0 0 2px ${info.primary}, 0 10px 26px -14px ${info.primary}` } : undefined}
                        >
                          <span className="relative grid h-14 place-items-center" style={{ background: info.gradient }}>
                            {active && <Check className="size-5 text-white" aria-hidden="true" />}
                          </span>
                          <span className="block space-y-1.5 p-2.5">
                            <span className="block text-xs font-bold leading-tight">{t(info.label)}</span>
                            <span className="flex gap-1" aria-hidden="true">
                              {info.dots.map((dot) => (
                                <span key={dot} className="size-3.5 rounded-full border border-black/10" style={{ background: dot }} />
                              ))}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="card-inner space-y-2 p-4">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <Globe className="size-4 text-sky" /> {t('menu.language')}
                  </p>
                  <Segmented
                    label={t('menu.language')}
                    value={lang}
                    onChange={(next) => {
                      setLang(next)
                      toast(next === 'bn' ? 'ভাষা: বাংলা' : 'Language: English')
                    }}
                    options={[
                      { value: 'bn', label: 'বাংলা' },
                      { value: 'en', label: 'English' },
                    ]}
                  />
                </div>

                <div className="card-inner flex items-center gap-3 p-4">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-bold">
                      {sound.on ? <Volume2 className="size-4 text-sun" aria-hidden="true" /> : <VolumeX className="size-4 text-muted" aria-hidden="true" />}
                      {t('menu.sound')}
                    </span>
                    <span className="mt-1 block text-xs text-muted text-pretty">{t('menu.sound_hint')}</span>
                  </span>
                  <button
                    role="switch"
                    aria-checked={sound.on}
                    aria-label={t('menu.sound')}
                    onClick={() => {
                      const next = !sound.on
                      soundStore.set({ on: next })
                      toast(next ? t('toast.sound_on') : t('toast.sound_off'))
                      if (next) {
                        unlockAudio()
                        window.setTimeout(playClick, 60)
                      }
                    }}
                    className={clsx(
                      'focus-ring relative h-8 w-14 shrink-0 rounded-full border border-line/15 transition',
                      sound.on ? 'bg-lime' : 'bg-surface2',
                    )}
                  >
                    <span
                      className={clsx(
                        'absolute top-1 grid size-6 place-items-center rounded-full bg-white shadow transition-all',
                        sound.on ? 'left-7' : 'left-1',
                      )}
                    >
                      {sound.on ? <Volume2 className="size-3.5 text-lime" aria-hidden="true" /> : <VolumeX className="size-3.5 text-muted" aria-hidden="true" />}
                    </span>
                  </button>
                </div>
              </Section>

              <Section title={t('games.title')}>
                <button
                  onClick={onGames}
                  className="card-inner focus-ring flex w-full items-center gap-3 p-4 text-left transition hover:brightness-125 active:scale-[0.99]"
                >
                  <span className="tint-lime grid size-11 shrink-0 place-items-center rounded-2xl">
                    <Gamepad2 className="size-5 text-accent" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{t('menu.games')}</span>
                    <span className="block text-xs text-muted text-pretty">{t('menu.games_d')}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                </button>
              </Section>

              <Section title={t('menu.support')}>
                <button
                  onClick={onFeedback}
                  className="card-inner focus-ring flex w-full items-center gap-3 p-4 text-left transition hover:brightness-125 active:scale-[0.99]"
                >
                  <span className="tint-sun grid size-11 shrink-0 place-items-center rounded-2xl">
                    <MessageSquareHeart className="size-5 text-sun" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{t('menu.feedback')}</span>
                    <span className="block text-xs text-muted text-pretty">{t('menu.feedback_d')}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                </button>
                <button
                  onClick={onSupport}
                  className="card-inner focus-ring flex w-full items-center gap-3 p-4 text-left transition hover:brightness-125 active:scale-[0.99]"
                >
                  <span className="tint-sky grid size-11 shrink-0 place-items-center rounded-2xl">
                    <LifeBuoy className="size-5 text-sky" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{t('menu.service')}</span>
                    <span className="block text-xs text-muted text-pretty">{t('menu.service_d')}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                </button>
              </Section>
            </div>

            <p className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs text-muted text-pretty">{t('menu.footer')}</p>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
