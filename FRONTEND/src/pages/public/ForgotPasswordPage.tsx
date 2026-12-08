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
  // How this server delivers reset links (unknown if an older server does not say).
  const [delivery, setDelivery] = useState<'email' | 'console' | 'none' | undefined>()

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
      const result = await api.requestPasswordReset(email)
      setDelivery(result.delivery)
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
          {delivery === 'email' ? 'Check your inbox.' : 'Request received.'}
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          {delivery === 'email' ? (
            <>
              If an account exists for <span className="font-medium text-zinc-900">{email}</span>, we have emailed it a
              reset link. The link works once and expires after a short time. It can take a few minutes to arrive, so
              check your spam folder too.
            </>
          ) : (
            <>
              If an account exists for <span className="font-medium text-zinc-900">{email}</span>, a reset link has been
              created for it.
            </>
          )}
        </p>

        {delivery !== 'email' ? (
          <Alert tone="info" title={delivery === 'console' ? 'Development setup' : 'No email will arrive'} className="mt-6">
            {isMockApi
              ? 'This demo does not send emails, so the reset link cannot be delivered.'
              : delivery === 'console'
                ? 'This server prints reset links in its console instead of emailing them.'
                : 'Email is not set up on this server, so the reset link cannot be delivered. Contact the site administrator for help.'}
          </Alert>
        ) : null}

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
