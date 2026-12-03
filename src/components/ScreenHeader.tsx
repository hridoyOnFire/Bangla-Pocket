import { ChevronLeft } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'

export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = usePrefs()
  return (
    <div className="flex items-center gap-1 px-1">
      <button
        onClick={onBack}
        aria-label={t('common.back')}
        className="focus-ring -ml-2 grid size-11 place-items-center rounded-full hover:bg-surface2/60"
      >
        <ChevronLeft className="size-6" />
      </button>
      <h1 className="display text-3xl font-bold">{title}</h1>
    </div>
  )
}
