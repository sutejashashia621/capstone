import { describe, expect, it } from 'vitest'
import { addDays, isRealDate, todayInIST } from '../src/lib/dates.js'

describe('IST dates', () => {
  it('rolls over to the next day at 18:30 UTC', () => {
    expect(todayInIST(new Date('2026-10-12T18:29:59Z'))).toBe('2026-10-12')
    expect(todayInIST(new Date('2026-10-12T18:30:00Z'))).toBe('2026-10-13')
    expect(todayInIST(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01')
  })

  it('accepts only real calendar dates', () => {
    for (const ok of ['2026-10-12', '2028-02-29']) expect(isRealDate(ok)).toBe(true)
    for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10', '26-10-12', '2026-1-2', '']) {
      expect(isRealDate(bad)).toBe(false)
    }
  })

  it('shifts dates across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
