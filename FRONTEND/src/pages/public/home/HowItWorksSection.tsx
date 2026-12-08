import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'

function StepArrow() {
  return (
    <svg
      viewBox="0 0 48 16"
      aria-hidden="true"
      focusable="false"
      className="absolute -right-7 top-10 hidden w-10 text-zinc-400 md:block lg:-right-9"
    >
      <path d="M2 8h40M34 2.5 41 8l-7 5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const STEPS = [
  {
    index: '01',
    title: 'Tell us what you have',
    text: 'Share details and photos of the clothes you want to donate.',
    image: '/assets/how-step-clothes.webp',
    alt: 'A neatly folded stack of donated clothes',
  },
  {
    index: '02',
    title: 'We pick it up',
    text: 'We coordinate a convenient collection from your location.',
    image: '/assets/how-step-pickup.webp',
    alt: 'An open cardboard donation box ready for collection',
  },
  {
    index: '03',
    title: 'It finds a home',
    text: 'Your clothes are delivered to people and communities in need.',
    image: '/assets/how-step-community.webp',
    alt: 'Hands passing a folded stack of clothes to its next home',
  },
]

export function HowItWorksSection() {
  return (
    <section className="border-b border-sand/60 bg-hero-beige">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="01" title="How it works" note="Simple steps. Real impact." />
        </Reveal>

        <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8 lg:gap-12">
          {STEPS.map((step, index) => (
            <Reveal key={step.index} as="li" delay={index * 90} className="relative">
              <img
                src={step.image}
                alt={step.alt}
                loading="lazy"
                className="h-40 w-auto max-w-[15rem] rounded-lg object-cover"
              />
              {index < STEPS.length - 1 ? <StepArrow /> : null}
              <div className="mt-5 flex items-start gap-3.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-800 font-mono text-[0.6875rem] text-cream">
                  {step.index}
                </span>
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-tight text-zinc-900">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 max-w-xs text-sm leading-6 text-zinc-600">{step.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}
