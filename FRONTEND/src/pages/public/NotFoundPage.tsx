import { ArrowLeft, House } from '@phosphor-icons/react'
import { Link, useNavigate } from 'react-router-dom'
import { buttonClass } from '../../components/ui/buttonClass'
import { usePageTitle } from '../../lib/hooks'

export function NotFoundPage() {
  usePageTitle('Page not found · ClothRelay')
  const navigate = useNavigate()

  return (
    <section className="border-b border-sand/60">
      <div className="mx-auto flex min-h-[70vh] max-w-7xl flex-col justify-center px-4 py-16 sm:px-6 lg:px-8">
        <p className="font-mono text-sm uppercase tracking-[0.3em] text-brand-600">Error 404</p>
        <h1 className="mt-5 max-w-2xl font-display text-4xl font-semibold leading-[1.06] tracking-tight text-zinc-950 sm:text-5xl">
          This page does not exist — and no donation is attached to it.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-7 text-zinc-600">
          The link may be outdated, or the address was typed incorrectly. Nothing has been lost;
          your donations are still where you left them.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link to="/" className={buttonClass('primary', 'lg')}>
            <House className="size-4" weight="regular" aria-hidden="true" />
            Go home
          </Link>
          <button type="button" onClick={() => navigate(-1)} className={buttonClass('secondary', 'lg')}>
            <ArrowLeft className="size-4" weight="regular" aria-hidden="true" />
            Go back
          </button>
        </div>
      </div>
    </section>
  )
}
