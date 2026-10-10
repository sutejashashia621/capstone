import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

export function Panel({
  className,
  children,
  as: Tag = 'div',
  id,
}: {
  className?: string
  children: ReactNode
  as?: 'div' | 'section' | 'aside'
  id?: string
}) {
  return (
    <Tag id={id} className={cn('rounded-2xl border border-sand/70 bg-cream shadow-[0_1px_0_rgba(29,51,37,0.04)]', className)}>{children}</Tag>
  )
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-zinc-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-sand/70', className)} role="presentation" />
}
