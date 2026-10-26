import { cn } from '../../lib/format'

/**
 * The ClothRelay signature mark: a sashiko-inspired woven stitch grid.
 * Used in the logo, as a stamp on garment tags, and as quiet decoration.
 */
export function WovenMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('shrink-0', className)} aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M6 9.5h20" strokeDasharray="3.2 2.4" />
        <path d="M8.2 16h15.6" strokeDasharray="2.2 2.6" />
        <path d="M6 22.5h20" strokeDasharray="3.2 2.4" />
        <path d="M9.5 6v20" strokeDasharray="3.2 2.4" />
        <path d="M22.5 6v20" strokeDasharray="3.2 2.4" />
      </g>
    </svg>
  )
}

/** Full-width woven thread divider for section breaks and footers. */
export function WeaveRule({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <div
      aria-hidden="true"
      role="presentation"
      className={cn(light ? 'weave-bg-light' : 'weave-bg', 'h-2.5 w-full opacity-60', className)}
    />
  )
}
