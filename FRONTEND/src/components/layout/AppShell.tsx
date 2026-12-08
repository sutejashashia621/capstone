import { Bell, EnvelopeSimple, List, ListChecks, SignOut, SquaresFour, TShirt, UserCircle, UsersThree, X, ClipboardText } from '@phosphor-icons/react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { cn, firstName } from '../../lib/format'
import { navFor, updatesLink, workspaceLabel } from '../../lib/navigation'
import { Logo } from '../brand/Logo'
import { Avatar } from '../ui/Avatar'
import { VerifyEmailBanner } from './VerifyEmailBanner'

const NAV_ICONS: Record<string, typeof SquaresFour> = {
  '/app': SquaresFour,
  '/app/operations': ListChecks,
  '/app/messages': EnvelopeSimple,
  '/app/roles': UsersThree,
  '/app/donate': TShirt,
  '/app/donations': ClipboardText,
  '/app/profile': UserCircle,
}

function navItemClass(isActive: boolean): string {
  return cn(
    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.9375rem] transition-colors duration-200',
    isActive
      ? 'bg-brand-100 font-medium text-brand-800'
      : 'text-zinc-600 hover:bg-parchment/60 hover:text-zinc-900',
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  const handleLogout = async () => {
    setLogoutError(null)
    try {
      await logout()
      navigate('/login')
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Could not log out. Try again.')
    }
  }

  return (
    <>
      <nav aria-label="Dashboard" className="flex flex-col gap-1">
        {navFor(user?.role).map((item) => {
          const Icon = NAV_ICONS[item.to]
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) => navItemClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  {Icon ? (
                    <Icon
                      className={cn('size-5 shrink-0', isActive ? 'text-brand-700' : 'text-zinc-400')}
                      weight="regular"
                      aria-hidden="true"
                    />
                  ) : null}
                  {item.label}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.9375rem] text-zinc-600 transition-colors duration-200 hover:bg-parchment/60 hover:text-zinc-900"
      >
        <SignOut className="size-5 shrink-0 text-zinc-400" weight="regular" aria-hidden="true" />
        Logout
      </button>
      {logoutError ? (
        <p role="alert" className="px-3 text-xs leading-5 text-red-600">
          Could not log out: {logoutError}
        </p>
      ) : null}
    </>
  )
}

function UserChip({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth()
  if (!user) return null
  return (
    <Link
      to="/app/profile"
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-lg border border-sand/70 bg-paper p-3 transition-colors hover:border-brand-300"
    >
      <Avatar name={user.fullName} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-zinc-900">
          {firstName(user.fullName)}
        </span>
        <span className="block truncate text-xs text-zinc-500">{user.email}</span>
      </span>
    </Link>
  )
}

function greetingFor(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function GreetingCluster() {
  const { user } = useAuth()
  if (!user) return null
  return (
    <div className="mx-auto hidden w-full max-w-6xl justify-end px-4 pt-6 sm:px-6 lg:flex lg:px-8 lg:pt-8">
      <div className="flex items-center gap-3">
        <Link
          to={updatesLink(user.role).to}
          aria-label={updatesLink(user.role).label}
          className="flex size-9 items-center justify-center rounded-full border border-sand/70 bg-cream text-zinc-500 transition-colors hover:border-brand-300 hover:text-brand-700"
        >
          <Bell className="size-[1.125rem]" weight="regular" aria-hidden="true" />
        </Link>
        <Link to="/app/profile" className="flex items-center gap-2.5" aria-label="Your profile">
          <Avatar name={user.fullName} size="sm" />
          <span className="leading-tight">
            <span className="block text-[0.6875rem] text-zinc-500">{greetingFor()},</span>
            <span className="block text-sm font-medium text-zinc-900">{firstName(user.fullName)}</span>
          </span>
        </Link>
      </div>
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { user } = useAuth()

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <div className="min-h-[100dvh] bg-paper lg:grid lg:grid-cols-[16.5rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-zinc-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-[100dvh] flex-col border-r border-sand/70 bg-cream px-4 py-6 lg:flex">
        <Link to="/" className="px-2" aria-label="ClothRelay home">
          <Logo />
        </Link>
        <div className="mt-8 flex flex-1 flex-col justify-between">
          <NavList />
          <div className="space-y-3">
            <UserChip />
            <p className="px-2 font-mono text-[0.625rem] uppercase tracking-[0.16em] text-zinc-400">
              {workspaceLabel(user?.role)}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-sand/70 bg-cream/90 px-4 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
                className="inline-flex size-10 items-center justify-center rounded-lg border border-sand text-zinc-700"
          aria-expanded={menuOpen}
          aria-controls="app-menu"
          aria-label="Open navigation menu"
        >
          <List className="size-5" weight="regular" aria-hidden="true" />
        </button>
        <Link to="/app" aria-label="ClothRelay dashboard">
          <Logo markClassName="size-8" />
        </Link>
        <Link to="/app/profile" className="rounded-full" aria-label="Your profile">
          <Avatar name={user?.fullName ?? 'ClothRelay'} size="sm" />
        </Link>
      </div>

      {/* Mobile drawer */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-zinc-950/40"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute left-0 top-0 flex h-full w-[19rem] max-w-[85vw] flex-col gap-6 bg-cream px-4 py-6 shadow-2xl animate-fade">
            <div className="flex items-center justify-between">
              <Logo />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
          className="inline-flex size-10 items-center justify-center rounded-lg border border-sand bg-paper text-zinc-700"
                aria-label="Close navigation menu"
              >
                <X className="size-5" weight="regular" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-1 flex-col justify-between">
              <NavList onNavigate={() => setMenuOpen(false)} />
              <div className="space-y-3">
                <UserChip onNavigate={() => setMenuOpen(false)} />
                <p className="px-2 font-mono text-[0.625rem] uppercase tracking-[0.16em] text-zinc-400">
                  {workspaceLabel(user?.role)}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-w-0">
        <GreetingCluster />
        <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pb-10 lg:pt-5">
          <VerifyEmailBanner />
          {children}
        </main>
      </div>
    </div>
  )
}
