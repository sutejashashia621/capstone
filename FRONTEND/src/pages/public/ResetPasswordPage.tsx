import { WarningCircle } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { PasswordField } from '../../components/ui/PasswordField'
import { usePageTitle } from '../../lib/hooks'
import { ApiError, api } from '../../services'

/** Opened from the link in the reset email: /reset-password?token=... The password rules match sign-up. */
export function ResetPasswordPage() {
  usePageTitle('Choose a new password · ClothRelay')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''

  const [form, setForm] = useState({ next: '', confirm: '' })
  const [errors, setErrors] = useState<{ next?: string; confirm?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [invalid, setInvalid] = useState(token === '')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const found: { next?: string; confirm?: string } = {}
    if (form.next.length < 8) found.next = 'Use at least 8 characters.'
    else if (!/[a-zA-Z]/.test(form.next) || !/\d/.test(form.next)) found.next = 'Include at least one letter and one number.'
    if (form.confirm !== form.next) found.confirm = 'Passwords do not match.'
    setErrors(found)
    if (found.next || found.confirm) return

    setSubmitting(true)
    try {
      await api.resetPassword(token, form.next)
      // The server ended every session of this account, so the next step is the login page.
      navigate('/login', { replace: true, state: { notice: 'Your password has been changed. Log in with your new password.' } })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'invalid_token') setInvalid(true)
      else setFormError(error instanceof Error ? error.message : 'Could not reset the password.')
    } finally {
      setSubmitting(false)
    }
  }

  if (invalid) {
    return (
      <div>
        <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-clay-200 bg-clay-100 text-clay-700">
          <WarningCircle className="size-6" weight="regular" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-zinc-900">This link will not work.</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          The reset link is invalid, has expired, or has already been used. Request a new one.
        </p>
        <div className="mt-7">
          <Link to="/forgot-password" className={buttonClass('primary', 'lg', 'w-full')}>
            Request a new link
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">Account recovery</p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">Choose a new password.</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">Pick a password you have not used elsewhere.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {formError ? (
          <Alert tone="error" title="Could not reset the password" onDismiss={() => setFormError(null)}>
            {formError}
          </Alert>
        ) : null}
        <PasswordField
          label="New password"
          autoComplete="new-password"
          required
          value={form.next}
          onChange={(event) => {
            setForm((prev) => ({ ...prev, next: event.target.value }))
            setErrors((prev) => ({ ...prev, next: undefined }))
          }}
          error={errors.next}
          hint="8+ characters with a letter and a number."
        />
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={(event) => {
            setForm((prev) => ({ ...prev, confirm: event.target.value }))
            setErrors((prev) => ({ ...prev, confirm: undefined }))
          }}
          error={errors.confirm}
        />
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Saving…' : 'Set new password'}
        </Button>
      </form>
    </div>
  )
}
