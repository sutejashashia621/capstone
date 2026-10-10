import { cn } from '../../lib/format'

/**
 * Torn-paper edge for full-bleed color sections.
 * Fill with `text-*` to match the neighbouring surface; flip for the bottom.
 */
export function TornEdge({ className, flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 22"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn('block h-[14px] w-full sm:h-[20px]', flip && 'rotate-180', className)}
    >
      <path
        d="M0 22h1440V12l-18 3-26-5-30 4-24-3-32 5-22-4-30 3-26-4-28 5-24-3-30 4-22-4-32 5-26-3-28 4-24-4-30 5-22-3-28 4-26-4-30 5-24-3-28 4-22-4-30 4-26-3-28 5-24-4-30 4-22-3-28 4-26-4-30 5-24-3-28 4-22-4-30 4-26-3-28 5-24-4-30 4-22-3-28 4-26-4-30 5-24-3-28 4-22-4-30 5-26-3-28 4-18 2v12H0Z"
        fill="currentColor"
      />
    </svg>
  )
}
