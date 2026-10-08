const ITEMS = [
  'shirts',
  't-shirts',
  'trousers',
  'jeans',
  'jackets',
  'sweaters',
  'dresses',
  'sarees',
  'kurtas',
  'woollens',
]

/** Deep-green kinetic band: doubles as a quiet cue for what can be donated. */
export function MarqueeBand() {
  const sequence = [...ITEMS, ...ITEMS]
  return (
    <div className="overflow-hidden border-b border-brand-950 bg-brand-900 py-3.5">
      <div className="flex w-max animate-marquee gap-10 hover:[animation-play-state:paused]">
        {sequence.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="flex items-center gap-10 font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-cream/80"
          >
            {item}
            <span className="size-1 rounded-full bg-clay-300" aria-hidden="true" />
          </span>
        ))}
      </div>
      <span className="sr-only">Shirts, t-shirts, trousers, jeans, jackets, sweaters, dresses, sarees, kurtas and woollens.</span>
    </div>
  )
}
