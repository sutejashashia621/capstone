import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '../../lib/format'
import './bits.css'

type MagnetProps = {
  children: ReactNode
  className?: string
  /** Maximum travel toward the pointer, in px. */
  max?: number
  /** How far the pointer must approach before reacting, in px. */
  padding?: number
}

/**
 * Dependency-free port of React Bits' Magnet: the child shifts a few pixels
 * toward the pointer on hover. Transform is written directly to the DOM
 * (no React re-renders) and disabled for coarse pointers / reduced motion.
 */
export function Magnet({ children, className, max = 4, padding = 60 }: MagnetProps) {
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const innerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const inner = innerRef.current
    if (!wrapper || !inner) return

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!finePointer.matches || reduced.matches) return

    const onMove = (event: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect()
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height / 2
      const dx = event.clientX - centerX
      const dy = event.clientY - centerY
      const radius = Math.max(rect.width, rect.height) / 2 + padding
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) {
        inner.style.transform = 'translate3d(0, 0, 0)'
        return
      }
      const clampedX = Math.max(-max, Math.min(max, dx / 6))
      const clampedY = Math.max(-max, Math.min(max, dy / 6))
      inner.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0)`
    }

    const onLeave = () => {
      inner.style.transform = 'translate3d(0, 0, 0)'
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    wrapper.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      wrapper.removeEventListener('pointerleave', onLeave)
      inner.style.transform = 'translate3d(0, 0, 0)'
    }
  }, [max, padding])

  return (
    <span ref={wrapperRef} className={cn('rb-magnet', className)}>
      <span ref={innerRef} className="rb-magnet-inner">
        {children}
      </span>
    </span>
  )
}
