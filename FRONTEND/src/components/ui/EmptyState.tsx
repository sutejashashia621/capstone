import type { ReactNode } from 'react'
import { EmptyArt } from '../brand/EmptyArt'
import type { ButtonSize, ButtonVariant } from './buttonClass'
import { buttonClass } from './buttonClass'
import { cn } from '../../lib/format'

interface EmptyStateProps {
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  secondaryLabel?: string
  onSecondary?: () => void
  actionVariant?: ButtonVariant
  size?: 'panel' | 'page'
  children?: ReactNode
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  actionVariant = 'primary',
  size = 'panel',
  children,
}: EmptyStateProps) {
  const actionSize: ButtonSize = size === 'page' ? 'md' : 'sm'
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-3xl border border-dashed border-zinc-300 bg-zinc-50/60 text-center',
        size === 'page' ? 'px-6 py-14' : 'px-6 py-10',
      )}
    >
      <EmptyArt className={size === 'page' ? 'size-28' : 'size-20'} />
      <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-900">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-500">{description}</p>
      {children}
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className={buttonClass(actionVariant, actionSize, 'mt-5')}>
          {actionLabel}
        </button>
      ) : null}
      {secondaryLabel && onSecondary ? (
        <button
          type="button"
          onClick={onSecondary}
          className={buttonClass('ghost', actionSize, 'mt-2 text-zinc-600')}
        >
          {secondaryLabel}
        </button>
      ) : null}
    </div>
  )
}
