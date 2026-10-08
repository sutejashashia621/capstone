/** Typed, failure-tolerant access to browser storage. */

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown): void {
  window.localStorage.setItem(key, JSON.stringify(value))
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export function readSession<T>(key: string, fallback: T): T {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeSession(key: string, value: unknown): void {
  window.sessionStorage.setItem(key, JSON.stringify(value))
}

export function removeSession(key: string): void {
  try {
    window.sessionStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export const STORAGE_KEYS = {
  users: 'rewoven.users.v1',
  donations: 'rewoven.donations.v1',
  counter: 'rewoven.counter.v1',
  seeded: 'rewoven.seeded.v1',
  localSession: 'rewoven.session.v1',
  tempSession: 'rewoven.session.temporary.v1',
} as const
