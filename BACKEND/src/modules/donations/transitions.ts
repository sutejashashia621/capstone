import type { DonationStatus, Role } from '../../generated/prisma/client.js'

/**
 * Donations move forward one step at a time:
 * Submitted -> Verified -> Pickup Assigned -> Picked Up -> Delivered.
 */
export const NEXT_STATUS: Record<DonationStatus, DonationStatus | null> = {
  SUBMITTED: 'VERIFIED',
  VERIFIED: 'PICKUP_ASSIGNED',
  PICKUP_ASSIGNED: 'PICKED_UP',
  PICKED_UP: 'DELIVERED',
  DELIVERED: null,
}

/**
 * Who may move a donation INTO each status. Donors appear nowhere: every state after
 * "Submitted" is a staff action. Review and pickup assignment are admin work; the
 * physical hand-offs can also be done by pickup staff. Recipient organisations get no
 * transitions until their requirements are defined.
 */
export const ROLES_FOR_TARGET: Record<DonationStatus, readonly Role[]> = {
  SUBMITTED: [],
  VERIFIED: ['ADMIN'],
  PICKUP_ASSIGNED: ['ADMIN'],
  PICKED_UP: ['PICKUP_STAFF', 'ADMIN'],
  DELIVERED: ['PICKUP_STAFF', 'ADMIN'],
}

/** Roles that may open any donation (not only their own). */
export const STAFF_ROLES: readonly Role[] = ['PICKUP_STAFF', 'ADMIN']

/**
 * What the given role may do next with a donation in `status`. `status` is the next stage;
 * `permitted` says whether THIS role may perform it. `null` once the donation is delivered.
 * Clients use this instead of copying the rules, so the server stays the single source of truth.
 */
export function nextActionFor(status: DonationStatus, role: Role): { status: DonationStatus; permitted: boolean } | null {
  const next = NEXT_STATUS[status]
  return next ? { status: next, permitted: ROLES_FOR_TARGET[next].includes(role) } : null
}

export type TransitionCheck = 'ok' | 'invalid' | 'forbidden'

/** `invalid`: not the next step. `forbidden`: the next step, but not for this role. */
export function checkTransition(from: DonationStatus, to: DonationStatus, role: Role): TransitionCheck {
  if (NEXT_STATUS[from] !== to) return 'invalid'
  return ROLES_FOR_TARGET[to].includes(role) ? 'ok' : 'forbidden'
}
