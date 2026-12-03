import { useState } from 'react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Star } from 'lucide-react'
import { usePrefs } from '@/i18n/prefs'
import { saveFeedback } from '@/lib/data'
import { Button, Notice, Sheet } from './ui'

function Form({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs()
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [message, setMessage] = useState('')

  const submit = () => {
    saveFeedback({ id: crypto.randomUUID().slice(0, 8), rating, message: message.trim(), ts: Date.now() })
    toast.success(t('feedback.done'))
    onClose()
  }

  return (
    <div className="space-y-4">
      <h2 className="display text-2xl text-balance">{t('feedback.title')}</h2>
      <div>
        <p className="mb-2 text-sm font-semibold">{t('feedback.rating')}</p>
        <div role="radiogroup" aria-label={t('feedback.rating')} className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => {
            const filled = n <= (hover || rating)
            return (
              <button
                key={n}
                role="radio"
                aria-checked={rating === n}
                aria-label={t('feedback.star', { n: String(n) })}
                onMouseEnter={() => setHover(n)}
                onClick={() => setRating(n)}
                className="focus-ring grid size-12 place-items-center rounded-2xl transition active:scale-90"
              >
                <Star className={clsx('size-8 transition', filled ? 'fill-sun text-sun' : 'text-muted')} />
              </button>
            )
          })}
        </div>
      </div>
      <div className="card-inner p-4">
        <label htmlFor="fb-message" className="eyebrow">
          {t('feedback.message')}
        </label>
        <textarea
          id="fb-message"
          rows={4}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('feedback.message_ph')}
          className="mt-1 w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted/50"
        />
        <p className="num text-right text-xs text-muted">{message.length}/500</p>
      </div>
      <Notice>{t('feedback.local')}</Notice>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button className="flex-1" disabled={rating === 0} onClick={submit}>
          {t('feedback.submit')}
        </Button>
      </div>
    </div>
  )
}

export function FeedbackSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = usePrefs()
  return (
    <Sheet open={open} onClose={onClose} title={t('feedback.title')}>
      {open && <Form onClose={onClose} />}
    </Sheet>
  )
}
