import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { Logo } from '../brand/Logo'

export function AuthSplash() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-zinc-50 px-4">
      <Logo />
      <div className="h-1.5 w-44 overflow-hidden rounded-full bg-zinc-200">
        <div className="h-full w-1/2 rounded-full bg-brand-600 animate-shimmer" />
      </div>
      <p className="text-sm text-zinc-500">Loading your workspace…</p>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <AuthSplash />
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  return <>{children}</>
}
