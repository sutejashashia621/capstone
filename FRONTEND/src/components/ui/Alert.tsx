import { Info, WarningCircle, CheckCircle, X } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

type Tone = 'info' | 'success' | 'error'

const TONES: Record<Tone, { wrapper: string; icon: ReactNode }> = {
  info: {
    wrapper: 'border-sky-200 bg-sky-50 text-sky-900',
    icon: <Info className="size-5 text-sky-600" weight="regular" aria-hidden="true" />,
  },
  success: {
    wrapper: 'border-brand-200 bg-brand-50 text-brand-900',
    icon: <CheckCircle className="size-5 text-brand-600" weight="regular" aria-hidden="true" />,
  },
  error: {
    wrapper: 'border-red-200 bg-red-50 text-red-900',
    icon: <WarningCircle className="size-5 text-red-600" weight="regular" aria-hidden="true" />,
  },
}

export function Alert({
  tone = 'info',
  title,
  children,
  onDismiss,
  className,
}: {
  tone?: Tone
  title?: ReactNode
  children?: ReactNode
  onDismiss?: () => void
  className?: string
}) {
  const toneStyle = TONES[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm',
        toneStyle.wrapper,
        className,
      )}
    >
      <span className="mt-0.5 shrink-0">{toneStyle.icon}</span>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className={cn(title ? 'mt-1' : undefined, 'leading-6')}>{children}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="-m-1 rounded-full p-1 opacity-60 transition hover:opacity-100"
          aria-label="Dismiss message"
        >
          <X className="size-4" weight="regular" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}
