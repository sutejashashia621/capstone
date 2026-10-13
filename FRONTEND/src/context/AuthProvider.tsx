import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, onSessionExpired } from '../services'
import type { LoginInput, ProfileInput, SignupInput, User } from '../types'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const current = await api.getCurrentUser()
    setUser(current)
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .getCurrentUser()
      .then((current) => {
        if (cancelled) return
        setUser(current)
        setLoading(false)
      })
      .catch(() => {
        // The backend could not be reached: show the signed-out screens (where a login attempt
        // will report the real problem) instead of an endless loading splash.
        if (cancelled) return
        setUser(null)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The server ended the session (expired, revoked, password changed elsewhere): drop the user,
  // and RequireAuth sends them to the login page.
  useEffect(() => onSessionExpired(() => setUser(null)), [])

  const login = useCallback(async (input: LoginInput) => {
    const account = await api.login(input)
    setUser(account)
    return account
  }, [])

  const signup = useCallback(async (input: SignupInput) => {
    const account = await api.signup(input)
    setUser(account)
    return account
  }, [])

  const logout = useCallback(async () => {
    await api.logout()
    setUser(null)
  }, [])

  const updateProfile = useCallback(async (input: ProfileInput) => {
    const account = await api.updateProfile(input)
    setUser(account)
    return account
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, signup, logout, updateProfile, refresh }),
    [user, loading, login, signup, logout, updateProfile, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
