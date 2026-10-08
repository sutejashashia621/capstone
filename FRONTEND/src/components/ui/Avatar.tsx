import { cn } from '../../lib/format'

const TINTS = [
  'bg-brand-100 text-brand-800',
  'bg-zinc-200 text-zinc-800',
  'bg-amber-100 text-amber-800',
  'bg-sky-100 text-sky-800',
]

function tintFor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997
  return TINTS[hash % TINTS.length]
}

export function Avatar({
  name,
  className,
  size = 'md',
}: {
  name: string
  className?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-2xl font-semibold tracking-tight',
        tintFor(name),
        size === 'sm' && 'size-9 text-sm',
        size === 'md' && 'size-11 text-[0.9375rem]',
        size === 'lg' && 'size-16 text-xl',
        className,
      )}
    >
      {initials || '—'}
    </span>
  )
}
