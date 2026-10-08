import { useEffect, useRef, useState } from 'react'
import { cn } from '../../lib/format'
import './bits.css'

type CountUpProps = {
  value: number
  /** Called with the animated value; must be a pure stringifier. */
  format?: (value: number) => string
  duration?: number
  className?: string
  /** Decimal places kept before formatting. Default: derived from value. */
  decimals?: number
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function canAnimate(): boolean {
  return (
    typeof IntersectionObserver !== 'undefined' &&
    typeof window !== 'undefined' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Dependency-free port of React Bits' CountUp: counts from 0 to `value`
 * once the element enters the viewport, using rAF + a CSS tabular-nums
 * wrapper so the surrounding layout never shifts.
 */
export function CountUp({
  value,
  format = (n) => String(n),
  duration = 1400,
  className,
  decimals,
}: CountUpProps) {
  const [animate] = useState(canAnimate)
  const [display, setDisplay] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!animate || !el) return

    const places = decimals ?? (Number.isInteger(value) ? 0 : 2)
    let frame = 0
    let started = false

    const run = () => {
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration)
        const current = easeOutCubic(t) * value
        setDisplay(Number(current.toFixed(places)))
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !started) {
          started = true
          run()
          observer.disconnect()
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(el)

    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [animate, value, duration, decimals])

  return (
    <span ref={ref} className={cn('rb-count', className)}>
      {animate ? format(display) : format(value)}
    </span>
  )
}
