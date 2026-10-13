import { describe, expect, it } from 'vitest'
import type { DonationStatus } from '../types'
import { buildTimeline, type TimelineEvent } from './timeline'

const at = (n: number) => `2026-10-0${n}T10:00:00.000Z`
const forward = (status: DonationStatus, n: number, note?: string): TimelineEvent => ({ status, at: at(n), ...(note ? { note } : {}) })
const returned = (to: DonationStatus, from: DonationStatus, n: number): TimelineEvent => ({
  status: to, at: at(n), note: `Returned to ${to} from ${from} by an administrator`, revertedFrom: from,
})
const states = (view: ReturnType<typeof buildTimeline>) => view.stages.map((s) => `${s.stage}:${s.state}`)

describe('the status timeline', () => {
  it('shows an ordinary donation as before: reached stages with their own dates, the rest pending', () => {
    const view = buildTimeline([forward('Submitted', 1), forward('Verified', 2)], 'Verified')
    expect(states(view)).toEqual(['Submitted:done', 'Verified:current', 'Pickup Assigned:pending', 'Picked Up:pending', 'Delivered:pending'])
    expect(view.stages[0]!.event?.at).toBe(at(1))
    expect(view.stages[1]!.event?.at).toBe(at(2))
    expect(view.stages[2]!.event).toBeUndefined()
    expect(view.corrections).toEqual([])
  })

  it('does not show the date of a step that was undone: that stage is pending again', () => {
    const timeline = [forward('Submitted', 1), forward('Verified', 2), forward('Pickup Assigned', 3), returned('Verified', 'Pickup Assigned', 4)]
    const view = buildTimeline(timeline, 'Verified')
    expect(states(view)).toEqual(['Submitted:done', 'Verified:current', 'Pickup Assigned:pending', 'Picked Up:pending', 'Delivered:pending'])
    expect(view.stages[2]!.event).toBeUndefined() // not the undone step's date
  })

  it('uses the correction only as a correction, never as the stage’s own event', () => {
    const timeline = [forward('Submitted', 1), forward('Verified', 2), returned('Submitted', 'Verified', 3)]
    const view = buildTimeline(timeline, 'Submitted')
    expect(view.stages[0]!.event).toEqual(forward('Submitted', 1)) // the original submission, not the correction
    expect(view.stages[1]!.event).toBeUndefined()
    expect(view.corrections).toEqual([returned('Submitted', 'Verified', 3)])
  })

  it('after moving forward again, shows the NEW date and note for that stage, not the first one', () => {
    const timeline = [
      forward('Submitted', 1), forward('Verified', 2, 'first review'), returned('Submitted', 'Verified', 3), forward('Verified', 4, 'second review'),
    ]
    const view = buildTimeline(timeline, 'Verified')
    expect(view.stages[1]!.event).toEqual(forward('Verified', 4, 'second review'))
    expect(view.stages[1]!.state).toBe('current')
  })

  it('keeps every correction visible, oldest first, even after the donation moves on', () => {
    const timeline = [
      forward('Submitted', 1), forward('Verified', 2), returned('Submitted', 'Verified', 3), forward('Verified', 4), forward('Pickup Assigned', 5), returned('Verified', 'Pickup Assigned', 6),
    ]
    expect(buildTimeline(timeline, 'Verified').corrections.map((e) => e.at)).toEqual([at(3), at(6)])
  })

  it('handles a delivery that was undone and made again, showing the latest delivery', () => {
    const timeline = [
      forward('Submitted', 1), forward('Verified', 2), forward('Pickup Assigned', 3), forward('Picked Up', 4),
      forward('Delivered', 5, 'Delivered to Asha Foundation'), returned('Picked Up', 'Delivered', 6), forward('Delivered', 7, 'Delivered to Second Home Trust'),
    ]
    const view = buildTimeline(timeline, 'Delivered')
    expect(view.stages.at(-1)).toMatchObject({ stage: 'Delivered', state: 'done', event: { note: 'Delivered to Second Home Trust' } })
    expect(view.corrections).toHaveLength(1)
  })

  it('shows a delivered donation whose delivery was undone as "Picked Up", with Delivered pending', () => {
    const timeline = [
      forward('Submitted', 1), forward('Verified', 2), forward('Pickup Assigned', 3), forward('Picked Up', 4),
      forward('Delivered', 5, 'Delivered to Asha Foundation'), returned('Picked Up', 'Delivered', 6),
    ]
    const view = buildTimeline(timeline, 'Picked Up')
    expect(states(view).at(-1)).toBe('Delivered:pending')
    expect(view.stages.at(-1)!.event).toBeUndefined()
  })

  it('does not mutate or reorder the log it is given', () => {
    const timeline = [forward('Submitted', 1), forward('Verified', 2), returned('Submitted', 'Verified', 3)]
    const copy = JSON.parse(JSON.stringify(timeline))
    buildTimeline(timeline, 'Submitted')
    expect(timeline).toEqual(copy)
  })
})
