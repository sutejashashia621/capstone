import { useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react'
import { cn } from '../../lib/format'
import './bits.css'

type RevealProps = {
  children: ReactNode
  as?: ElementType
  className?: string
  /** Delay before the reveal begins, in ms. */
  delay?: number
  /** Transition duration, in ms. */
  duration?: number
  /** Initial upward travel distance, in px. */
  y?: number
  threshold?: number
  rootMargin?: string
}

/**
 * Dependency-free port of React Bits' ScrollReveal: a one-time, in-view
 * fade-up using a single CSS transition (transform / opacity only).
 */
export function Reveal({
  children,
  as,
  className,
  delay = 0,
  duration = 650,
  y = 16,
  threshold = 0.15,
  rootMargin = '0px 0px -8% 0px',
}: RevealProps) {
  const [shown, setShown] = useState(() => typeof IntersectionObserver === 'undefined')
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true)
          observer.disconnect()
        }
      },
      { threshold, rootMargin },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [threshold, rootMargin])

  const Tag = (as ?? 'div') as ElementType

  return (
    <Tag
      ref={ref}
      className={cn('rb-reveal', shown && 'is-in', className)}
      style={
        {
          '--rb-delay': `${delay}ms`,
          '--rb-dur': `${duration}ms`,
          '--rb-y': `${y}px`,
        } as CSSProperties
      }
    >
      {children}
    </Tag>
  )
}
