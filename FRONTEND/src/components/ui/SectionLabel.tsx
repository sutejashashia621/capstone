import { cn } from '../../lib/format'

/**
 * Numbered editorial section label, e.g. "01 / HOW IT WORKS".
 * Used consistently across marketing sections.
 */
export function SectionLabel({
  index,
  title,
  note,
  tone = 'dark',
  className,
}: {
  index?: string
  title: string
  note?: string
  tone?: 'dark' | 'light'
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-4', className)}>
      <p
        className={cn(
          'shrink-0 font-mono text-[0.6875rem] uppercase tracking-[0.22em]',
          tone === 'dark' ? 'text-zinc-800' : 'text-white',
        )}
      >
        {index ? (
          <>
            <span className={tone === 'dark' ? 'text-clay-600' : 'text-clay-200'}>{index}</span>
            <span aria-hidden="true" className={tone === 'dark' ? 'text-zinc-400' : 'text-white/50'}>
              {'  /  '}
            </span>
          </>
        ) : null}
        {title}
      </p>
      <span aria-hidden="true" className={cn('min-w-6 flex-1', tone === 'dark' ? 'rule-stitch' : 'rule-stitch-light')} />
      {note ? (
        <p
          className={cn(
            'hidden shrink-0 text-right font-mono text-[0.625rem] uppercase leading-4 tracking-[0.18em] sm:block',
            tone === 'dark' ? 'text-zinc-400' : 'text-white/60',
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}
