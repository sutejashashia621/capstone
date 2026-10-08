import { EnvelopeSimple, Phone } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { Logo } from '../brand/Logo'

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
  return (
    <footer className="border-t border-zinc-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
          <div className="max-w-sm">
            <Link to="/" aria-label="Rewoven home">
              <Logo />
            </Link>
            <p className="mt-4 text-sm leading-6 text-zinc-600">
              A clothing donation and redistribution platform. List what you no longer wear,
              schedule a pickup, and follow your donation until it reaches an organisation that
              can use it.
            </p>
            <p className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs leading-5 text-zinc-500">
              This site is a student prototype. Sample records and figures are illustrative — no
              real pickups, payments or emails are processed here.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-zinc-400">
                {column.title}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="text-sm text-zinc-600 transition-colors hover:text-zinc-900"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-zinc-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs text-zinc-500">© 2026 Rewoven · CSET400C capstone</p>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-500">
            <li className="inline-flex items-center gap-1.5">
              <EnvelopeSimple className="size-4 text-zinc-400" weight="regular" aria-hidden="true" />
              hello@rewoven.example
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Phone className="size-4 text-zinc-400" weight="regular" aria-hidden="true" />
              +91 80 4711 2086 (sample)
            </li>
          </ul>
        </div>
      </div>
    </footer>
  )
}
