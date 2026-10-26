import { ArrowRight } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { usePageTitle } from '../../lib/hooks'
import { validateSignup, hasErrors, type Errors } from '../../lib/validation'
import type { SignupInput } from '../../types'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { CheckboxField, TextField } from '../../components/ui/Field'
import { PasswordField } from '../../components/ui/PasswordField'
import { isMockApi } from '../../services'

type FormState = SignupInput & { confirm: string; terms: boolean }

const INITIAL: FormState = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirm: '',
  terms: false,
}

export function SignupPage() {
  usePageTitle('Sign up · ClothRelay')
  const { signup, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/app'

  const [form, setForm] = useState<FormState>(INITIAL)
  const [errors, setErrors] = useState<Errors<FormState>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/app" replace />

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const found = validateSignup(form)
    setErrors(found)
    if (hasErrors(found)) {
      setFormError('Please correct the highlighted fields.')
      return
    }

    setSubmitting(true)
    try {
      await signup({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
      })
      navigate(from, { replace: true })
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
        Create your account
      </p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">
        Start donating in under a minute.
      </h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        An account lets you list clothes, schedule pickups and track every donation.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {formError ? (
          <Alert tone="error" title="We could not create your account" onDismiss={() => setFormError(null)}>
            {formError}
          </Alert>
        ) : null}

        <TextField
          id="signup-name"
          label="Full name"
          autoComplete="name"
          placeholder="Ananya Deshmukh"
          required
          value={form.fullName}
          onChange={(event) => set('fullName', event.target.value)}
          error={errors.fullName}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            id="signup-email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={form.email}
            onChange={(event) => set('email', event.target.value)}
            error={errors.email}
          />
          <TextField
            id="signup-phone"
            label="Phone number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            required
            value={form.phone}
            onChange={(event) => set('phone', event.target.value)}
            error={errors.phone}
            hint="Used only for pickup coordination."
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <PasswordField
            label="Password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            required
            value={form.password}
            onChange={(event) => set('password', event.target.value)}
            error={errors.password}
            hint="8+ characters with a letter and a number."
          />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Repeat your password"
            required
            value={form.confirm}
            onChange={(event) => set('confirm', event.target.value)}
            error={errors.confirm}
          />
        </div>

        <CheckboxField
          id="signup-terms"
          checked={form.terms}
          onChange={(checked) => set('terms', checked)}
          error={errors.terms}
          label={
            <>
              I agree to share the details above with ClothRelay for donation coordination
              {isMockApi ? ', and I understand this is a prototype that stores data only in this browser.' : '.'}
            </>
          }
        />

        <Button type="submit" size="lg" loading={submitting} className="mt-1 w-full">
          {submitting ? 'Creating account…' : 'Sign up'}
          {!submitting ? <ArrowRight className="size-4" weight="regular" aria-hidden="true" /> : null}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-600">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-700 underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  )
}
