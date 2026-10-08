import { Check } from '@phosphor-icons/react'
import { cn } from '../../lib/format'

interface StepperProps {
  steps: string[]
  current: number
  onSelect?: (index: number) => void
}

export function Stepper({ steps, current, onSelect }: StepperProps) {
  return (
    <nav aria-label="Donation progress">
      {/* Desktop rail */}
      <ol className="hidden md:flex md:items-center">
        {steps.map((step, index) => {
          const state = index < current ? 'done' : index === current ? 'current' : 'todo'
          const selectable = onSelect && index < current
          return (
            <li key={step} className={cn('flex items-center', index < steps.length - 1 && 'flex-1')}>
              <button
                type="button"
                onClick={selectable ? () => onSelect(index) : undefined}
                disabled={!selectable}
                aria-current={state === 'current' ? 'step' : undefined}
                className={cn(
                  'group flex items-center gap-2.5 rounded-full py-1 pr-3 text-left transition',
                  selectable ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-[0.75rem] transition-colors duration-300',
                    state === 'done' && 'border-brand-700 bg-brand-700 text-white',
                    state === 'current' && 'border-brand-700 bg-white text-brand-700 ring-4 ring-brand-100',
                    state === 'todo' && 'border-zinc-300 bg-white text-zinc-400',
                  )}
                >
                  {state === 'done' ? <Check className="size-4" weight="bold" aria-hidden="true" /> : index + 1}
                </span>
                <span
                  className={cn(
                    'text-sm transition-colors',
                    state === 'current' ? 'font-medium text-zinc-900' : 'text-zinc-500',
                    state === 'done' && 'text-zinc-700',
                  )}
                >
                  {step}
                </span>
              </button>
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-2 h-px flex-1 transition-colors duration-300',
                    index < current ? 'bg-brand-600' : 'bg-zinc-200',
                  )}
                />
              ) : null}
            </li>
          )
        })}
      </ol>

      {/* Mobile progress */}
      <div className="md:hidden">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-zinc-900">
            <span className="font-mono text-zinc-400">
              {current + 1}/{steps.length}
            </span>{' '}
            {steps[current]}
          </p>
          <p className="text-xs text-zinc-500">Step {current + 1} of {steps.length}</p>
        </div>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={current + 1}
          aria-label="Donation progress"
        >
          <div
            className="h-full rounded-full bg-brand-700 transition-[width] duration-500 ease-fluid"
            style={{ width: `${((current + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>
    </nav>
  )
}
