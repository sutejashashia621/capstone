/** Pickup dates are calendar dates in India Standard Time (UTC+5:30, no daylight saving). */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Today's date in IST as YYYY-MM-DD, for any instant. */
export function todayInIST(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
}

/** True only for real calendar dates (rejects 2026-02-30 and 2026-13-01). */
export function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** Shifts a YYYY-MM-DD date by whole days. */
export function addDays(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
