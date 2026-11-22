import type { DonationStatus, Role } from '../../generated/prisma/client.js'

/** Administrators, and the owner, who can do everything an administrator can (and also assigns roles). */
export const ADMIN_ROLES: readonly Role[] = ['ADMIN', 'OWNER']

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
  VERIFIED: ADMIN_ROLES,
  PICKUP_ASSIGNED: ADMIN_ROLES,
  PICKED_UP: ['PICKUP_STAFF', ...ADMIN_ROLES],
  DELIVERED: ['PICKUP_STAFF', ...ADMIN_ROLES],
}

/**
 * Roles that may SUBMIT donations (and upload the photos that go with them). Donation submission is a donor
 * operation only: staff, administrators, the owner and recipient organisations work with donations that donors
 * have submitted, but never submit their own. Enforced by the backend, whatever the frontend shows or hides.
 */
export const DONOR_ROLES: readonly Role[] = ['DONOR']

/** Roles that may open any donation (not only their own). */
export const STAFF_ROLES: readonly Role[] = ['PICKUP_STAFF', ...ADMIN_ROLES]

/**
 * What the given role may do next with a donation in `status`. `status` is the next stage;
 * `permitted` says whether THIS role may perform it. `null` once the donation is delivered.
 * Clients use this instead of copying the rules, so the server stays the single source of truth.
 */
export function nextActionFor(status: DonationStatus, role: Role): { status: DonationStatus; permitted: boolean } | null {
  const next = NEXT_STATUS[status]
  return next ? { status: next, permitted: ROLES_FOR_TARGET[next].includes(role) } : null
}

/**
 * The stage an administrator can return a donation to, if it was advanced by mistake: always the
 * immediately previous one. A donation at "Submitted" cannot go back any further. This is the
 * exact inverse of NEXT_STATUS (a test enforces it), so a reversal can never skip a stage.
 */
export const PREVIOUS_STATUS: Record<DonationStatus, DonationStatus | null> = {
  SUBMITTED: null,
  VERIFIED: 'SUBMITTED',
  PICKUP_ASSIGNED: 'VERIFIED',
  PICKED_UP: 'PICKUP_ASSIGNED',
  DELIVERED: 'PICKED_UP',
}

/** Only administrators may return a donation to a previous stage (pickup staff and donors may not). */
export const REVERT_ROLES: readonly Role[] = ADMIN_ROLES

/**
 * What the given role may do to undo the last step: the stage it would return to, and whether THIS
 * role may do it. `null` when there is nothing to return to (the donation is at "Submitted").
 */
export function previousActionFor(status: DonationStatus, role: Role): { status: DonationStatus; permitted: boolean } | null {
  const previous = PREVIOUS_STATUS[status]
  return previous ? { status: previous, permitted: REVERT_ROLES.includes(role) } : null
}

export type TransitionCheck = 'ok' | 'invalid' | 'forbidden'

/** `invalid`: not the next step. `forbidden`: the next step, but not for this role. */
export function checkTransition(from: DonationStatus, to: DonationStatus, role: Role): TransitionCheck {
  if (NEXT_STATUS[from] !== to) return 'invalid'
  return ROLES_FOR_TARGET[to].includes(role) ? 'ok' : 'forbidden'
}
