import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { isNavItemVisible } from '../../lib/operations'
import type { Role } from '../../types'

/**
 * Keeps people out of screens that are not meant for their role, by sending them back to the
 * dashboard. This only saves them from a page that would show errors: the server independently
 * refuses every request they could make from it, so this is never the security boundary.
 */
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!isNavItemVisible(roles, user?.role)) return <Navigate to="/app" replace />
  return <>{children}</>
}
