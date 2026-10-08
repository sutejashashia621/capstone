import { ArrowRight, Images, MapPin, Package, Truck } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { Reveal } from '../../../components/bits/Reveal'
import { buttonClass } from '../../../components/ui/buttonClass'
import { SectionHeading } from '../../../components/ui/SectionHeading'

const STEPS = [
  {
    index: '01',
    title: 'List what you no longer wear',
    meta: 'About 2 minutes',
    text: 'Pick the clothing type, condition and quantity, then write a short description. Anything wearable can be listed — from school shirts to sarees.',
    icon: Package,
  },
  {
    index: '02',
    title: 'Add photos and a pickup address',
    meta: 'One or two photos helps',
    text: 'A couple of clear pictures let us check the batch before anyone travels. Choose a date and a time slot that suits you.',
    icon: Images,
  },
  {
    index: '03',
    title: 'We collect from your door',
    meta: 'You get a status trail',
    text: 'A pickup is assigned to your address. The donation moves from submitted to picked up, and every step is timestamped in your dashboard.',
    icon: Truck,
  },
  {
    index: '04',
    title: 'Sorted, then passed on',
    meta: 'Where it lands matters',
    text: 'Collected clothes are sorted by type, age group and condition, then routed to recipient organisations that need that specific mix.',
    icon: MapPin,
  },
]

export function HowItWorksSection() {
  return (
    <section className="border-b border-zinc-200/70">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            align="split"
            eyebrow="How it works"
            title="Four steps from cupboard to community."
            description="No drop-off centres, no coordinating over calls. The whole donation is planned from your dashboard."
            action={
              <Link to="/how-it-works" className={buttonClass('secondary', 'md')}>
                See the full process
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
            }
          />
        </Reveal>

        <ol className="mt-12 border-t border-zinc-200">
          {STEPS.map((step, index) => (
            <Reveal
              key={step.index}
              as="li"
              delay={index * 80}
              className="grid gap-4 border-b border-zinc-200 py-7 md:grid-cols-[4rem_1.1fr_1.5fr_2.5rem] md:items-start md:gap-8"
            >
              <span className="font-mono text-sm text-brand-600">{step.index}</span>
              <div>
                <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{step.title}</h3>
                <p className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
                  {step.meta}
                </p>
              </div>
              <p className="text-[0.9375rem] leading-7 text-zinc-600">{step.text}</p>
              <span className="hidden justify-self-end text-brand-600 md:block">
                <step.icon className="size-6" weight="regular" aria-hidden="true" />
              </span>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}
