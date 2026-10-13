import { describe, expect, it, vi } from 'vitest'
import { emitSessionExpired, onSessionExpired } from './sessionEvents'

describe('session expiry events', () => {
  it('notifies every listener, and stops after unsubscribing', () => {
    const a = vi.fn()
    const b = vi.fn()
    const offA = onSessionExpired(a)
    const offB = onSessionExpired(b)
    emitSessionExpired()
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 1])
    offA()
    emitSessionExpired()
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 2])
    offB()
  })

  it('tolerates a listener that unsubscribes while being notified', () => {
    const later = vi.fn()
    const off = onSessionExpired(() => off())
    const offLater = onSessionExpired(later)
    expect(() => emitSessionExpired()).not.toThrow()
    expect(later).toHaveBeenCalledTimes(1)
    offLater()
  })
})
