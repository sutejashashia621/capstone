import { cn } from '../../lib/format'
import { WovenMark } from './WovenMark'

export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[0.65rem] bg-brand-800 text-cream',
        className,
      )}
      aria-hidden="true"
    >
      <WovenMark className="size-[68%]" />
    </span>
  )
}

export function Logo({
  className,
  markClassName,
  tone = 'dark',
}: {
  className?: string
  markClassName?: string
  tone?: 'dark' | 'light'
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={markClassName ?? 'size-8'} />
      <span
        className={cn(
          'font-display text-[1.375rem] font-semibold leading-none tracking-tight',
          tone === 'dark' ? 'text-zinc-900' : 'text-cream',
        )}
      >
        ClothRelay
      </span>
    </span>
  )
}
