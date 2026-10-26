import { ArrowLeft, EnvelopeSimple } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, isMockApi } from '../../services'
import { usePageTitle } from '../../lib/hooks'
import { isValidEmail } from '../../lib/validation'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'

export function ForgotPasswordPage() {
  usePageTitle('Reset password · ClothRelay')

  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.')
      return
    }
    setError(undefined)

    setSubmitting(true)
    try {
      await api.requestPasswordReset(email)
      setSent(true)
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Could not process the request.')
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div>
        <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-brand-200 bg-brand-50 text-brand-700">
          <EnvelopeSimple className="size-6" weight="regular" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-zinc-900">
          Check your inbox.
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          If an account exists for <span className="font-medium text-zinc-900">{email}</span>, a
          reset link would be sent to it within a few minutes.
        </p>

        <Alert tone="info" title="Prototype note" className="mt-6">
          {isMockApi
            ? 'This frontend does not send real emails. The reset flow is simulated so the interface can be demonstrated end to end.'
            : 'Reset links are delivered by email once an email service is configured for this deployment. Until then no email is sent.'}
        </Alert>

        <div className="mt-7 flex flex-col gap-3">
          <Link to="/login" className="w-full">
            <Button variant="primary" size="lg" className="w-full">
              Back to log in
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => {
              setSent(false)
              setEmail('')
            }}
          >
            Use a different email
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
        Account recovery
      </p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">
        Reset your password.
      </h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Enter the email you signed up with and we will walk you through setting a new password.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {formError ? (
          <Alert tone="error" title="Request failed" onDismiss={() => setFormError(null)}>
            {formError}
          </Alert>
        ) : null}

        <TextField
          id="reset-email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setError(undefined)
          }}
          error={error}
        />

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Sending…' : 'Send reset instructions'}
        </Button>
      </form>

      <Link
        to="/login"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900"
      >
        <ArrowLeft className="size-4" weight="regular" aria-hidden="true" />
        Back to log in
      </Link>
    </div>
  )
}
