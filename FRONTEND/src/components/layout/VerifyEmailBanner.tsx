import { useState } from 'react'
import { useAuth } from '../../context/auth-context'
import { api } from '../../services'
import { Alert } from '../ui/Alert'

/**
 * Shown to signed-in people whose email is not verified yet. They can look around, but the server refuses
 * donations and photo uploads until they verify. Resending asks the server, which says honestly if the mail
 * could not be sent.
 */
export function VerifyEmailBanner() {
  const { user, refresh } = useAuth()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  if (!user || user.emailVerified !== false) return null

  const resend = async () => {
    setState('sending')
    setError(null)
    try {
      const result = await api.resendVerificationEmail()
      if (result.alreadyVerified) await refresh()
      setState(result.sent ? 'sent' : 'idle')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send the email.')
      setState('idle')
    }
  }

  return (
    <Alert tone="info" title="Verify your email to start donating" className="mb-6">
      We sent a link to <span className="font-medium">{user.email}</span>. Until you open it you can look around, but you
      cannot create donations or upload photos.{' '}
      {state === 'sent' ? (
        <span className="font-medium">A new link is on its way. Check your inbox.</span>
      ) : (
        <button
          type="button"
          onClick={resend}
          disabled={state === 'sending'}
          className="font-medium underline underline-offset-4 disabled:opacity-60"
        >
          {state === 'sending' ? 'Sending…' : 'Send the link again'}
        </button>
      )}
      {error ? <span className="mt-1 block text-red-700">{error}</span> : null}
    </Alert>
  )
}
