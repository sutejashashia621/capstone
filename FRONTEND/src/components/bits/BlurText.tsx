import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { cn } from '../../lib/format'
import './bits.css'

type BlurTextProps = {
  text: string
  /** Substring rendered in the accent colour, e.g. "a second life." */
  accent?: string
  accentClassName?: string
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div'
  className?: string
  /** Stagger between words, in ms. */
  delay?: number
  /** Per-word transition duration, in ms. */
  duration?: number
  /** Initial upward travel distance, in px. */
  y?: number
  /** Initial blur radius, in px. */
  blur?: number
  threshold?: number
  rootMargin?: string
}

type Token = { text: string; accent: boolean }

function tokenize(text: string, accent?: string): Token[] {
  const tokens: Token[] = []
  const push = (chunk: string, isAccent: boolean) => {
    for (const word of chunk.split(/\s+/)) {
      if (word) tokens.push({ text: word, accent: isAccent })
    }
  }

  if (accent && text.includes(accent)) {
    const at = text.indexOf(accent)
    push(text.slice(0, at), false)
    push(accent, true)
    push(text.slice(at + accent.length), false)
  } else {
    push(text, false)
  }
  return tokens
}

/**
 * React Bits `BlurText` — one-time blur-to-sharp, slight upward entrance for a
 * headline. Words share a single transition timeline (no word-by-word travel),
 * so the whole line settles within ~600-800ms.
 */
export function BlurText({
  text,
  accent,
  accentClassName,
  as = 'h1',
  className,
  delay = 30,
  duration = 600,
  y = 12,
  blur = 8,
  threshold = 0.2,
  rootMargin = '0px',
}: BlurTextProps) {
  const [shown, setShown] = useState(() => typeof IntersectionObserver === 'undefined')
  const [settled, setSettled] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const tokens = useMemo(() => tokenize(text, accent), [text, accent])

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

  const total = duration + Math.max(0, tokens.length - 1) * delay

  useEffect(() => {
    if (!shown) return
    const timer = window.setTimeout(() => setSettled(true), total + 120)
    return () => window.clearTimeout(timer)
  }, [shown, total])

  const Tag = as

  return (
    <Tag
      ref={ref}
      className={cn('rb-text', settled && 'is-done', className)}
    >
      {tokens.map((token, index) => (
        <Fragment key={`${token.text}-${index}`}>
          <span
            className={cn('rb-word', shown && 'is-in', token.accent && accentClassName)}
            style={
              {
                '--rb-delay': `${index * delay}ms`,
                '--rb-dur': `${duration}ms`,
                '--rb-y': `${y}px`,
                '--rb-blur': `${blur}px`,
              } as CSSProperties
            }
          >
            {token.text}
          </span>
          {index < tokens.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </Tag>
  )
}
