import type { CSSProperties } from 'react'

/** Load-in cascade helper for the `.stagger` animation (delay = index * 80ms). */
export function staggerStyle(index: number): CSSProperties {
  return { '--i': index } as CSSProperties
}

/** React Bits list-entrance helper for the `.rb-item` animation. */
export function listEntranceStyle(index: number): CSSProperties {
  return { '--rb-i': index } as CSSProperties
}
