import { EnvelopeSimple, Phone } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { canDonate } from '../../lib/navigation'
import { isMockApi } from '../../services'
import { Logo } from '../brand/Logo'
import { WeaveRule } from '../brand/WovenMark'

const COLUMNS = [
  {
    title: 'Platform',
    links: [
      { to: '/how-it-works', label: 'How it works' },
      { to: '/about', label: 'About the project' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Take part',
    links: [
      { to: '/signup', label: 'Create an account' },
      { to: '/login', label: 'Log in' },
      { to: '/app/donate', label: 'Donate clothes' },
    ],
  },
]

export function PublicFooter() {
  const { user } = useAuth()
  // Signed-in staff and admins cannot donate, so the donation link is not offered to them.
  const hideDonate = Boolean(user) && !canDonate(user?.role)
  return (
    <footer className="bg-brand-950 text-white">
      <WeaveRule light />
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
          <div className="max-w-sm">
            <Link to="/" aria-label="ClothRelay home">
              <Logo tone="light" />
            </Link>
            <p className="mt-4 text-sm leading-6 text-white/70">
              A clothing donation and redistribution platform. List what you no longer wear,
              schedule a pickup, and follow your donation until it reaches an organisation that
              can use it.
            </p>
            <p className="mt-4 rounded-xl border border-white/15 bg-white/5 px-3.5 py-3 text-xs leading-5 text-white/60">
              {isMockApi
                ? 'This site is a student prototype running as an in-browser demo. Sample records and figures are illustrative; no real pickups, payments or emails take place.'
                : 'This site is a student prototype. Sample records and figures are illustrative, and no real pickups or payments take place. Account emails (verification and password reset) may be sent.'}
            </p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-clay-200/80">
                {column.title}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links
                  .filter((link) => !(hideDonate && link.to === '/app/donate'))
                  .map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="text-sm text-white/70 transition-colors hover:text-cream"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs text-white/50">© 2026 ClothRelay · CSET400C capstone</p>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/50">
            <li className="inline-flex items-center gap-1.5">
              <EnvelopeSimple className="size-4 text-white/40" weight="regular" aria-hidden="true" />
              Contact email not yet available.
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Phone className="size-4 text-white/40" weight="regular" aria-hidden="true" />
              Phone number not yet available.
            </li>
          </ul>
        </div>
      </div>
    </footer>
  )
}
