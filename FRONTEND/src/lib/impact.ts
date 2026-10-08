/**
 * Impact figures shown on the marketing site (home hero row + impact section).
 *
 * These are mock values for the prototype — the same figures that already
 * existed in the app. When a backend is available, replace this constant with
 * a `RewovenApi.getImpactStats()` call returning the same shape; the
 * components render whatever this module exports.
 */
export interface ImpactStat {
  /** Display label, e.g. "Items pledged". */
  label: string
  /** Numeric value, animated with CountUp where used. */
  value: number
}

export const IMPACT_STATS: ImpactStat[] = [
  { label: 'Items pledged', value: 1284 },
  { label: 'Pickups scheduled this week', value: 36 },
  { label: 'Batches sorted last month', value: 218 },
]
