import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

interface ChipGroupProps<T extends string> {
  label: ReactNode
  name: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  error?: string
  hint?: string
  className?: string
  /** `auto` lets the chips wrap naturally; pass a number for equal columns. */
  columns?: 'auto' | number
}

export function ChipGroup<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
  error,
  hint,
  className,
  columns = 'auto',
}: ChipGroupProps<T>) {
  const gridClass =
    columns === 'auto' ? 'flex flex-wrap gap-2' : `grid gap-2 grid-cols-2 sm:grid-cols-3`

  return (
    <fieldset className={cn('flex flex-col gap-3', className)} aria-invalid={error ? true : undefined}>
      <legend className="text-sm font-medium text-zinc-800">{label}</legend>
      <div className={gridClass} role="presentation">
        {options.map((option) => {
          const active = option === value
          return (
            <label
              key={option}
              className={cn(
                'cursor-pointer select-none rounded-full border px-4 py-2 text-sm transition-all duration-200 ease-fluid',
                active
                  ? 'border-brand-700 bg-brand-700 text-white shadow-[0_10px_20px_-14px_rgba(20,58,53,0.9)]'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 active:scale-[0.98]',
                columns !== 'auto' && 'rounded-xl text-center',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={active}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              {option}
            </label>
          )
        })}
      </div>
      {error ? (
        <p role="alert" className="text-[0.8125rem] text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[0.8125rem] text-zinc-500">{hint}</p>
      ) : null}
    </fieldset>
  )
}
