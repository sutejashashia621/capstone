import type { DonationStatus, EventActor, Role } from '../types'
import { STATUS_ORDER } from './options'

export interface TimelineEvent {
  status: DonationStatus
  at: string
  note?: string
  actor?: EventActor
  /** Set only on an administrator's correction: the stage the donation was returned FROM. */
  revertedFrom?: DonationStatus
}

export type StageState = 'done' | 'current' | 'pending'

export interface StageView {
  stage: DonationStatus
  state: StageState
  /** The event that put the donation into this stage, for stages it has reached. Never a stale one. */
  event: TimelineEvent | undefined
}

export interface TimelineView {
  stages: StageView[]
  /** Administrators' corrections, oldest first. Shown separately so history stays visible. */
  corrections: TimelineEvent[]
}

/**
 * Turns the event log into what the timeline shows. The log is append-only: when a donation is
 * returned to an earlier stage, a correction event is ADDED, and when it moves forward again another
 * forward event is added. So for each stage we use the LATEST forward event (never a correction),
 * and only for stages the donation has actually reached; stages it was returned past show as
 * pending, without the date of an undone step.
 */
export function buildTimeline(timeline: TimelineEvent[], status: DonationStatus): TimelineView {
  const active = STATUS_ORDER.indexOf(status)
  const stages = STATUS_ORDER.map((stage, index): StageView => {
    const done = index < active || (stage === 'Delivered' && status === 'Delivered')
    const current = index === active && !done
    const forward = timeline.filter((entry) => entry.status === stage && !entry.revertedFrom)
    return {
      stage,
      state: done ? 'done' : current ? 'current' : 'pending',
      event: done || current ? forward.at(-1) : undefined,
    }
  })
  return { stages, corrections: timeline.filter((entry) => entry.revertedFrom) }
}

const ACTOR_ROLE_LABEL: Record<Role, string> = {
  donor: 'Donor',
  pickup_staff: 'Pickup staff',
  admin: 'Administrator',
  recipient_org: 'Recipient organisation',
  owner: 'Owner',
}

/** The attribution line under a stage. Older events with no stored actor are said so, never guessed. */
export function actorLine(actor: EventActor | undefined): string {
  if (!actor) return 'Actor not recorded'
  const role = ACTOR_ROLE_LABEL[actor.role]
  return actor.name ? `By ${actor.name} · ${role}` : `By ${role}`
}
