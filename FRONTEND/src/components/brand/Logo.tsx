import { cn } from '../../lib/format'

export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('shrink-0', className)} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" className="fill-brand-700" />
      <path
        d="M10.4 9.4 13.6 8c.7 1.6 2.4 2.6 2.4 2.6s1.7-1 2.4-2.6l3.2 1.4 2.3 4.3-2.9 1.4v9.1H11v-9.1l-2.9-1.4 2.3-4.3Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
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
          'text-[1.0625rem] font-semibold tracking-[-0.03em]',
          tone === 'dark' ? 'text-zinc-900' : 'text-white',
        )}
      >
        Rewoven
      </span>
    </span>
  )
}
