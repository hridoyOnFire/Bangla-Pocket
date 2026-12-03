import { usePrefs } from '@/i18n/prefs'
import { TokenUSDC, TokenUSDT } from '@web3icons/react'

export function AmountField({
  value,
  onChange,
  label,
  balance,
  onMax,
  error,
  id,
  symbol = 'USDC',
}: {
  value: string
  onChange: (next: string) => void
  label: string
  balance?: string
  onMax?: () => void
  error?: string
  id: string
  symbol?: 'USDC' | 'USDT'
}) {
  const { t } = usePrefs()
  return (
    <div className="card-inner p-4">
      <label htmlFor={id} className="eyebrow">
        {label}
      </label>
      <div className="mt-1 flex items-center gap-3">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          aria-invalid={!!error}
          onChange={(event) => {
            const next = event.target.value.replace(',', '.')
            if (/^\d*\.?\d*$/.test(next)) onChange(next)
          }}
          className="display num min-w-0 flex-1 bg-transparent text-4xl font-bold outline-none placeholder:text-muted/40"
        />
        <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-sm font-semibold">
          {symbol === 'USDT' ? <TokenUSDT variant="branded" size={18} /> : <TokenUSDC variant="branded" size={18} />}
          {symbol}
        </span>
      </div>
      <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs">
        <span className={error ? 'text-coral' : 'text-muted'} role={error ? 'alert' : undefined}>
          {error ?? (balance ? `${t('common.balance')}: ${balance}` : '')}
        </span>
        {onMax && (
          <button type="button" onClick={onMax} className="focus-ring min-h-8 rounded-lg px-2 font-semibold text-accent">
            {t('common.max')}
          </button>
        )}
      </div>
    </div>
  )
}
