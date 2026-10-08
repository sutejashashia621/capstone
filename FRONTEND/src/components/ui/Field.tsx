import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/format'

export const inputClass =
  'w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-[0.9375rem] leading-6 text-zinc-900 shadow-[0_1px_0_rgba(24,24,27,0.02)] transition-[border-color,box-shadow] duration-200 ease-fluid placeholder:text-zinc-400 hover:border-zinc-400 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100 aria-invalid:border-red-500 aria-invalid:focus:ring-red-100 disabled:bg-zinc-100 disabled:text-zinc-500'

const selectClass = cn(inputClass, 'appearance-none bg-no-repeat pr-10')

function fallbackId(label: ReactNode): string {
  const text = typeof label === 'string' ? label.toLowerCase().replace(/\s+/g, '-') : ''
  return `field-${text || 'input'}`
}

function FieldShell({
  id,
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  id: string
  label: ReactNode
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="text-sm font-medium text-zinc-800">
        {label}
        {required ? (
          <span className="ml-1 text-brand-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[0.8125rem] leading-5 text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.8125rem] leading-5 text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`
  if (hint) return `${id}-hint`
  return undefined
}

interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className' | 'aria-invalid'> {
  id?: string
  label: ReactNode
  error?: string
  hint?: string
  className?: string
}

export function TextField({
  id,
  label,
  error,
  hint,
  required,
  className,
  ...rest
}: TextFieldProps) {
  const fieldId = id ?? fallbackId(label)
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={className}>
      <input
        id={fieldId}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        required={required}
        {...rest}
      />
    </FieldShell>
  )
}

interface TextareaFieldProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'className' | 'aria-invalid'> {
  id?: string
  label: ReactNode
  error?: string
  hint?: string
  className?: string
}

export function TextareaField({
  id,
  label,
  error,
  hint,
  required,
  className,
  ...rest
}: TextareaFieldProps) {
  const fieldId = id ?? fallbackId(label)
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={className}>
      <textarea
        id={fieldId}
        className={cn(inputClass, 'min-h-28 resize-y')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        required={required}
        {...rest}
      />
    </FieldShell>
  )
}

interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'className' | 'aria-invalid'> {
  id?: string
  label: ReactNode
  error?: string
  hint?: string
  className?: string
  placeholder?: string
}

export function SelectField({
  id,
  label,
  error,
  hint,
  required,
  className,
  placeholder,
  children,
  ...rest
}: SelectFieldProps) {
  const fieldId = id ?? fallbackId(label)
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={className}>
      <div className="relative">
        <select
          id={fieldId}
          className={selectClass}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, error, hint)}
          required={required}
          {...rest}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {children}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 12 8"
          className="pointer-events-none absolute right-4 top-1/2 h-2 w-3 -translate-y-1/2 text-zinc-400"
        >
          <path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </FieldShell>
  )
}

interface CheckboxFieldProps {
  id?: string
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
  hint?: string
  className?: string
  disabled?: boolean
}

export function CheckboxField({
  id = 'checkbox',
  label,
  checked,
  onChange,
  error,
  hint,
  className,
  disabled,
}: CheckboxFieldProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-zinc-700">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-zinc-300 accent-brand-700"
        />
        <span className="leading-6">{label}</span>
      </label>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[0.8125rem] text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.8125rem] text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
