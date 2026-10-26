import { ArrowLeft } from '@phosphor-icons/react'
import { Link, Outlet } from 'react-router-dom'
import { Logo } from '../brand/Logo'
import { isMockApi } from '../../services'

const PROMISES = [
  { index: '01', title: 'List what you have', text: 'Add clothing, photos and a pickup address.' },
  { index: '02', title: 'We collect it', text: 'A pickup slot is reserved at your door.' },
  { index: '03', title: 'It reaches someone', text: 'Sorted clothes go to organisations that need them.' },
]

export function AuthLayout() {
  return (
    <div className="grid min-h-[100dvh] bg-paper lg:grid-cols-[1fr_1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" aria-label="ClothRelay home">
            <Logo />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-zinc-500 transition-colors hover:bg-white hover:text-zinc-900"
          >
            <ArrowLeft className="size-4" weight="regular" aria-hidden="true" />
            Back to site
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-10 sm:py-14">
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </div>
      </div>

      <aside className="relative hidden overflow-hidden bg-brand-900 px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="weave-bg-light absolute inset-0" aria-hidden="true" />
        <div className="absolute -right-24 -top-24 size-72 rounded-full border border-white/10" />
        <div className="absolute -right-10 top-24 size-40 rounded-full border border-white/10" />

        <div className="relative max-w-md">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-clay-200">
            ClothRelay · clothing redistribution
          </p>
          <h2 className="mt-5 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-cream xl:text-5xl">
            The clothes you outgrow still fit <span className="italic text-clay-200">someone else</span>.
          </h2>
          <p className="mt-5 max-w-sm text-base leading-7 text-white/70">
            ClothRelay keeps the whole journey in one place: what you donated, when it gets picked up,
            and where it ends up.{isMockApi ? ' This prototype runs entirely in your browser.' : ''}
          </p>
        </div>

        <ol className="relative grid gap-6">
          {PROMISES.map((item) => (
            <li key={item.index} className="flex gap-4 border-t border-dashed border-white/20 pt-4">
              <span className="font-mono text-xs text-clay-200">{item.index}</span>
              <div>
                <p className="text-sm font-medium text-cream">{item.title}</p>
                <p className="mt-1 text-sm text-white/65">{item.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="relative font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-white/45">
          {isMockApi ? 'Prototype — no emails are sent, no data leaves this device' : 'Capstone prototype — your data is stored on the ClothRelay server'}
        </p>
      </aside>
    </div>
  )
}
