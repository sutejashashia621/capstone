import { Check } from '@phosphor-icons/react'
import { cn } from '../../lib/format'

interface StepperProps {
  steps: string[]
  current: number
  onSelect?: (index: number) => void
}

/**
 * Donation tag stepper: numbered plates on a stitched thread, labels beneath.
 * Completed plates are clickable so donors can jump back to fix a section.
 */
export function Stepper({ steps, current, onSelect }: StepperProps) {
  return (
    <nav aria-label="Donation progress">
      {/* Desktop rail */}
      <ol className="hidden md:flex md:items-start">
        {steps.map((step, index) => {
          const state = index < current ? 'done' : index === current ? 'current' : 'todo'
          const selectable = onSelect && index < current
          const first = index === 0
          const last = index === steps.length - 1
          return (
            <li key={step} className="flex min-w-0 flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-0 flex-1 border-t-2 border-dashed',
                    first ? 'border-transparent' : index <= current ? 'border-brand-600' : 'border-sand',
                  )}
                />
                <button
                  type="button"
                  onClick={selectable ? () => onSelect(index) : undefined}
                  disabled={!selectable}
                  aria-current={state === 'current' ? 'step' : undefined}
                  aria-label={`${step}${state === 'done' ? ' (completed)' : ''}`}
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border font-mono text-[0.75rem] transition-colors duration-300',
                    state === 'done' && 'border-brand-700 bg-brand-700 text-cream',
                    state === 'current' && 'border-brand-700 bg-brand-700 text-cream ring-4 ring-brand-100',
                    state === 'todo' && 'border-sand bg-cream text-zinc-400',
                    selectable ? 'cursor-pointer' : 'cursor-default',
                  )}
                >
                  {state === 'done' ? <Check className="size-4" weight="bold" aria-hidden="true" /> : String(index + 1).padStart(2, '0')}
                </button>
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-0 flex-1 border-t-2 border-dashed',
                    last ? 'border-transparent' : index < current ? 'border-brand-600' : 'border-sand',
                  )}
                />
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  'mt-2 text-xs',
                  state === 'current' ? 'font-semibold text-zinc-900' : 'text-zinc-500',
                  state === 'done' && 'text-zinc-700',
                )}
              >
                {step}
              </span>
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
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-parchment"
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
