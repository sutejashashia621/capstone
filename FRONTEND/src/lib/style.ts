import type { CSSProperties } from 'react'

/** Load-in cascade helper for the `.stagger` animation (delay = index * 80ms). */
export function staggerStyle(index: number): CSSProperties {
  return { '--i': index } as CSSProperties
}
