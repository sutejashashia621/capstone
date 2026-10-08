import type { ReactNode } from 'react'
import type { ClothingType } from '../../types'
import { cn } from '../../lib/format'

export type GarmentIconName = ClothingType | 'Box' | 'Hanger'

/**
 * Lightweight line-silhouette garment illustrations.
 * All icons share one stroke language so they read as a single family —
 * used in the donate picker, dashboard journal rows and editorial sections.
 */
const PATHS: Record<GarmentIconName, ReactNode> = {
  Shirt: (
    <>
      <path d="M17 8l5.5 3.5h3L31 8l7.5 5-3.5 6.5L31 17v23H17V17l-4 2.5L9.5 13 17 8Z" />
      <path d="M17 8c2 3.5 4 4.5 7 4.5s5-1 7-4.5" />
      <path d="M24 12.5V40" />
      <circle cx="24" cy="19" r="0.4" />
      <circle cx="24" cy="25" r="0.4" />
      <circle cx="24" cy="31" r="0.4" />
    </>
  ),
  'T-shirt': (
    <>
      <path d="M17 9l5.5 3.5h3L31 9l7.5 5.5L35 21l-4-2.5V39H17V18.5l-4 2.5L9.5 14.5 17 9Z" />
      <path d="M19.5 9.5c1.5 2.6 3 3.5 4.5 3.5s3-.9 4.5-3.5" />
    </>
  ),
  Trousers: (
    <>
      <path d="M15 7h18l2.5 34h-9.5L24 22l-2 19H12.5L15 7Z" />
      <path d="M15 12.5h18" />
    </>
  ),
  Jeans: (
    <>
      <path d="M15 7h18l2.5 34h-9.5L24 22l-2 19H12.5L15 7Z" />
      <path d="M15 12.5h18" />
      <path d="M16.5 15c.5 3 2 4.5 4.5 5M31.5 15c-.5 3-2 4.5-4.5 5" />
      <path d="M13.4 36.5h8.2M26.4 36.5h8.2" />
    </>
  ),
  Jacket: (
    <>
      <path d="M15 8l6 2.5h6L33 8l7 6-3.5 6-3.5-2v22H15V18l-3.5 2-3.5-6 7-6Z" />
      <path d="M24 16v24" />
      <path d="M24 16l-4.5-5.5M24 16l4.5-5.5" />
      <path d="M18.5 22h-2M31.5 22h-2" />
    </>
  ),
  Sweater: (
    <>
      <path d="M16 8l5.5 3.5h5L32 8l8 7-4 8-4-2.5V40H16V20.5l-4 2.5-4-8 8-7Z" />
      <path d="M19 8.5c1.8 3 3.5 4 5 4s3.2-1 5-4" />
      <path d="M16 35.5h16" />
    </>
  ),
  Dress: (
    <>
      <path d="M19 7h10l-1.5 13L36 41H12l8.5-21L19 7Z" />
      <path d="M20.5 20h7" />
      <path d="M19 7c1.7 2.6 3.3 3.4 5 3.4s3.3-.8 5-3.4" />
    </>
  ),
  Saree: (
    <>
      <path d="M14 7h20v34H14V7Z" />
      <path d="M14 7l20 34" />
      <path d="M24 22v19M28.5 24.5V41" />
      <path d="M14 35h20" />
    </>
  ),
  Kurta: (
    <>
      <path d="M17 7l4.5 3h5L31 7l6.5 5-3 5.5L31 15v26H17V15l-3.5 2.5-3-5.5L17 7Z" />
      <path d="M21.5 7L24 11l2.5-4" />
      <path d="M17 33v8M31 33v8" />
    </>
  ),
  Other: (
    <>
      <rect x="10" y="28" width="28" height="9" rx="3" />
      <rect x="13" y="19" width="22" height="9" rx="3" />
      <rect x="11" y="10" width="26" height="9" rx="3" />
      <path d="M24 10v27" />
    </>
  ),
  Box: (
    <>
      <path d="M7 17l17-9 17 9v16l-17 9-17-9V17Z" />
      <path d="M7 17l17 9 17-9M24 26v16" />
    </>
  ),
  Hanger: (
    <>
      <path d="M24 32L5 42h38L24 32Z" />
      <path d="M24 32V20" />
      <path d="M24 20c0-5 8-4 8 0" />
      <path d="M10 38h28" />
    </>
  ),
}

export function GarmentIcon({
  name,
  className,
}: {
  name: GarmentIconName
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn('shrink-0', className)}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  )
}
