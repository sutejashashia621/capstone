import { ArrowRight, List, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { cn } from '../../lib/format'
import { Logo } from '../brand/Logo'
import { buttonClass } from '../ui/buttonClass'

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/about', label: 'About' },
  { to: '/#impact', label: 'Impact' },
  { to: '/contact', label: 'Contact' },
]

function navClass(isActive: boolean): string {
  return cn(
    'rounded-md px-3.5 py-2 text-sm transition-colors duration-200',
    isActive ? 'font-medium text-zinc-900' : 'text-zinc-500 hover:bg-cream hover:text-zinc-900',
  )
}

export function PublicHeader() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()

  return (
    <header className="sticky top-0 z-40 border-b border-sand/70 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="rounded-lg" aria-label="ClothRelay home">
          <Logo />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => navClass(isActive)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <Link to="/app" className={buttonClass('primary', 'sm')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClass('ghost', 'sm')}>
                Log in
              </Link>
              <Link to="/signup" className={buttonClass('primary', 'sm')}>
                Donate Clothes
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-lg border border-sand bg-cream text-zinc-700 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <X className="size-5" weight="regular" aria-hidden="true" />
          ) : (
            <List className="size-5" weight="regular" aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        id="mobile-nav"
        hidden={!open}
        className="border-t border-sand/70 bg-paper px-4 pb-5 pt-3 md:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-2.5 text-[0.9375rem] transition-colors',
                  isActive ? 'bg-cream font-medium text-zinc-900' : 'text-zinc-600 hover:bg-cream',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-2">
          {user ? (
            <Link to="/app" onClick={() => setOpen(false)} className={buttonClass('primary', 'md')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/signup" onClick={() => setOpen(false)} className={buttonClass('primary', 'md')}>
                Donate Clothes
              </Link>
              <Link to="/login" onClick={() => setOpen(false)} className={buttonClass('secondary', 'md')}>
                Log in
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
