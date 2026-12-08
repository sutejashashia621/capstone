import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'

const FRAMES = [
  { src: '/assets/impact-child-boy.webp', alt: 'A smiling boy wearing a donated shirt' },
  { src: '/assets/impact-donated-clothes.webp', alt: 'A sorted pile of donated clothes ready for new homes' },
  { src: '/assets/impact-child-girl.webp', alt: 'A smiling girl wearing a donated top' },
]

export function ImpactSection() {
  return (
    <section id="impact" className="scroll-mt-20 border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="03" title="Real impact" />
        </Reveal>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_300px] lg:gap-12">
          <div>
            <Reveal>
              <p className="font-mono text-[0.6875rem] uppercase leading-5 tracking-[0.2em] text-zinc-500">
                Clothes today.
                <br />
                Brighter tomorrows.
              </p>
            </Reveal>

            <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
              {FRAMES.map((frame, index) => (
                <Reveal
                  key={frame.src}
                  delay={index * 80}
                  className="overflow-hidden rounded-md"
                >
                  <img
                    src={frame.src}
                    alt={frame.alt}
                    loading="lazy"
                    className="aspect-[88/98] h-auto w-full object-cover"
                  />
                </Reveal>
              ))}
            </div>
          </div>

          <Reveal delay={100} className="lg:pt-38">
            <blockquote className="font-display text-2xl font-medium leading-[1.25] tracking-tight text-zinc-900 sm:text-[1.75rem]">
              “Your donated clothes bring warmth, dignity and new beginnings.”
            </blockquote>
            <p className="mt-4 flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-zinc-400">
              <span aria-hidden="true" className="inline-block h-px w-6 bg-sand" />
              ClothRelay
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
