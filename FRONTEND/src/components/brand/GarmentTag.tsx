import type { ReactNode } from 'react'
import { cn } from '../../lib/format'
import { WovenMark } from './WovenMark'

/**
 * A garment-tag surface: punched hole, twine loop, mono metadata rows and a
 * woven stamp. Used for the hero composition, donation summaries and notes.
 */
export function GarmentTag({
  eyebrow,
  title,
  rows,
  note,
  stamp = true,
  className,
  children,
}: {
  eyebrow?: ReactNode
  title?: ReactNode
  rows?: [string, ReactNode][]
  note?: ReactNode
  stamp?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        'relative rounded-lg border border-sand bg-tag px-5 pb-5 pt-9 shadow-[0_18px_36px_-24px_rgba(29,51,37,0.45)]',
        className,
      )}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 60 34"
        className="absolute -top-1 left-1/2 h-9 w-16 -translate-x-1/2 text-clay-700"
      >
        <path
          d="M8 2c8 10 16 16 22 24M52 2c-8 10-16 16-22 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="30" cy="27" r="6.5" fill="#1d3325" opacity="0.88" />
        <circle cx="30" cy="27" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>

      {eyebrow ? (
        <p className="text-center font-mono text-[0.625rem] uppercase tracking-[0.28em] text-clay-700">
          {eyebrow}
        </p>
      ) : null}
      {title ? (
        <p className="mt-1.5 text-center font-display text-lg font-semibold tracking-tight text-zinc-900">
          {title}
        </p>
      ) : null}

      {rows && rows.length > 0 ? (
        <dl className="mt-4 space-y-1.5 border-t border-dashed border-sand pt-3">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="font-mono text-[0.625rem] uppercase tracking-[0.2em] text-zinc-500">
                {label}
              </dt>
              <dd className="font-mono text-[0.6875rem] tracking-tight text-zinc-900">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {children}

      {note ? (
        <p className="mt-4 border-t border-dashed border-sand pt-3 text-center font-display text-sm italic leading-6 text-brand-800">
          {note}
        </p>
      ) : null}

      {stamp ? (
        <WovenMark className="mx-auto mt-4 size-7 text-brand-800/70" />
      ) : null}
    </div>
  )
}
