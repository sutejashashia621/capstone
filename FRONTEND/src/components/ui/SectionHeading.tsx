import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600',
        className,
      )}
    >
      {children}
    </p>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = 'left',
  className,
}: {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  align?: 'left' | 'split'
  className?: string
}) {
  return (
    <div
      className={cn(
        align === 'split'
          ? 'flex flex-wrap items-end justify-between gap-6'
          : 'max-w-2xl',
        className,
      )}
    >
      <div className={cn(align === 'split' && 'max-w-2xl')}>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h2 className={cn('mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl')}>
          {title}
        </h2>
        {description ? (
          <p className="mt-4 text-base leading-7 text-zinc-600 sm:text-[1.0625rem]">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  )
}
