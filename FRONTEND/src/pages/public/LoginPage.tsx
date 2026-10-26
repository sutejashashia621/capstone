import { ArrowRight } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { DEMO_CREDENTIALS, SHOW_DEMO_LOGIN } from '../../services'
import { useAuth } from '../../context/auth-context'
import { usePageTitle } from '../../lib/hooks'
import { hasErrors, validateLogin, type Errors } from '../../lib/validation'
import type { LoginInput } from '../../types'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { CheckboxField, TextField } from '../../components/ui/Field'
import { PasswordField } from '../../components/ui/PasswordField'

const INITIAL: LoginInput = { email: '', password: '', remember: true }

export function LoginPage() {
  usePageTitle('Log in · ClothRelay')
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const routeState = location.state as { from?: string; notice?: string } | null
  const from = routeState?.from ?? '/app'
  // Set by the reset-password page after a successful reset.
  const notice = routeState?.notice

  const [form, setForm] = useState<LoginInput>(INITIAL)
  const [errors, setErrors] = useState<Errors<LoginInput>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const found = validateLogin(form)
    setErrors(found)
    if (hasErrors(found)) {
      setFormError('Please correct the highlighted fields.')
      return
    }

    setSubmitting(true)
    try {
      await login(form)
      navigate(from, { replace: true })
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (user) return <Navigate to="/app" replace />

  const useDemo = () => {
    setErrors({})
    setFormError(null)
    setForm({ email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password, remember: true })
  }

  return (
    <div>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
        Welcome back
      </p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">
        Log in to your donations.
      </h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Track pickups, manage your profile and start a new donation.
      </p>

      {notice ? (
        <Alert tone="success" title="Password changed" className="mt-6">
          {notice}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {formError ? (
          <Alert tone="error" title="Log in failed" onDismiss={() => setFormError(null)}>
            {formError}
          </Alert>
        ) : null}

        <TextField
          id="login-email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={form.email}
          onChange={(event) => {
            setForm((prev) => ({ ...prev, email: event.target.value }))
            setErrors((prev) => ({ ...prev, email: undefined }))
          }}
          error={errors.email}
        />

        <PasswordField
          label="Password"
          autoComplete="current-password"
          placeholder="Your password"
          required
          value={form.password}
          onChange={(event) => {
            setForm((prev) => ({ ...prev, password: event.target.value }))
            setErrors((prev) => ({ ...prev, password: undefined }))
          }}
          error={errors.password}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <CheckboxField
            id="login-remember"
            label="Remember me"
            checked={form.remember}
            onChange={(checked) => setForm((prev) => ({ ...prev, remember: checked }))}
          />
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Logging in…' : 'Log in'}
          {!submitting ? <ArrowRight className="size-4" weight="regular" aria-hidden="true" /> : null}
        </Button>
      </form>

      {SHOW_DEMO_LOGIN ? (
        <div className="mt-6 rounded-xl border border-dashed border-sand bg-cream px-4 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Demo account
              </p>
              <p className="mt-2 break-all font-mono text-xs text-zinc-700">{DEMO_CREDENTIALS.email}</p>
              <p className="mt-1 break-all font-mono text-xs text-zinc-700">
                password · {DEMO_CREDENTIALS.password}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={useDemo}>
              Use demo
            </Button>
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-center text-sm text-zinc-600">
        New here?{' '}
        <Link to="/signup" className="font-medium text-brand-700 underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  )
}
