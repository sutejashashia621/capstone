import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { useAuth } from '../../context/auth-context'
import { usePageTitle } from '../../lib/hooks'
import { ApiError, api } from '../../services'

type State = 'verifying' | 'verified' | 'invalid' | 'error'

/** Opened from the link in the verification email: /verify-email?token=... */
export function VerifyEmailPage() {
  usePageTitle('Verify your email · ClothRelay')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { user, refresh } = useAuth()

  const [state, setState] = useState<State>(token ? 'verifying' : 'invalid')
  const [message, setMessage] = useState<string | null>(null)
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [resendError, setResendError] = useState<string | null>(null)
  // The link works once, and React may run effects twice in development: remember the one request per token.
  const request = useRef<{ token: string; promise: Promise<void> } | null>(null)

  useEffect(() => {
    if (!token) return
    if (request.current?.token !== token) request.current = { token, promise: api.verifyEmail(token) }
    let cancelled = false
    request.current.promise
      .then(() => {
        if (cancelled) return
        setState('verified')
        // If this browser is signed in, pick up the new status so donating unlocks without signing in again.
        void refresh().catch(() => undefined)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.code === 'invalid_token') {
          setState('invalid')
        } else {
          setMessage(error instanceof Error ? error.message : 'Something went wrong.')
          setState('error')
        }
      })
    return () => {
      cancelled = true
    }
  }, [token, refresh])

  const sendAgain = async () => {
    setResend('sending')
    setResendError(null)
    try {
      await api.resendVerificationEmail()
      setResend('sent')
    } catch (error) {
      setResendError(error instanceof Error ? error.message : 'Could not send the email.')
      setResend('idle')
    }
  }

  if (state === 'verifying') {
    return (
      <div role="status">
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">Email verification</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">Verifying your email…</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">This only takes a moment.</p>
      </div>
    )
  }

  if (state === 'verified') {
    return (
      <div role="status">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-brand-200 bg-brand-50 text-brand-700">
          <CheckCircle className="size-6" weight="regular" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-zinc-900">Email verified.</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">Thank you. Your account can now create donations.</p>
        <div className="mt-7">
          <Link to={user ? '/app' : '/login'} className={buttonClass('primary', 'lg', 'w-full')}>
            {user ? 'Go to your dashboard' : 'Log in'}
          </Link>
        </div>
      </div>
    )
  }

  const invalid = state === 'invalid'
  return (
    <div>
      <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-clay-200 bg-clay-100 text-clay-700">
        <WarningCircle className="size-6" weight="regular" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-zinc-900">
        {invalid ? 'This link will not work.' : 'We could not verify your email.'}
      </h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        {invalid
          ? 'The link is invalid, has expired, has already been used, or was replaced by a newer one. Ask for a fresh link.'
          : message}
      </p>

      {resendError ? (
        <Alert tone="error" className="mt-5">
          {resendError}
        </Alert>
      ) : null}
      {resend === 'sent' ? (
        <Alert tone="success" className="mt-5">
          A new link is on its way. Check your inbox.
        </Alert>
      ) : null}

      <div className="mt-7 flex flex-col gap-3">
        {user ? (
          <Button size="lg" className="w-full" loading={resend === 'sending'} onClick={sendAgain}>
            Send a new link
          </Button>
        ) : (
          <Link to="/login" state={{ from: '/app' }} className={buttonClass('primary', 'lg', 'w-full')}>
            Log in to request a new link
          </Link>
        )}
      </div>
    </div>
  )
}
