import { Eye, EyeSlash } from '@phosphor-icons/react'
import { useId, useState, type InputHTMLAttributes } from 'react'
import { inputClass } from './Field'

interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id' | 'className' | 'aria-invalid'> {
  label: string
  error?: string
  hint?: string
  required?: boolean
}

export function PasswordField({
  label,
  error,
  hint,
  required,
  className,
  ...rest
}: PasswordFieldProps & { className?: string }) {
  const id = useId()
  const [visible, setVisible] = useState(false)

  return (
    <div className={`flex flex-col gap-2 ${className ?? ''}`}>
      <label htmlFor={id} className="text-sm font-medium text-zinc-800">
        {label}
        {required ? (
          <span className="ml-1 text-brand-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={`${inputClass} pr-11`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          required={required}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-parchment/70 hover:text-zinc-700"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? (
            <EyeSlash className="size-4" weight="regular" aria-hidden="true" />
          ) : (
            <Eye className="size-4" weight="regular" aria-hidden="true" />
          )}
        </button>
      </div>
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
