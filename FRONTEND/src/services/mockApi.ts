import { STORAGE_KEYS, readJson, readSession, removeKey, removeSession, writeJson, writeSession } from '../lib/storage'
import { isValidEmail } from '../lib/validation'
import { STATUS_ORDER } from '../lib/options'
import { cleanRecipientOrganisation, validateRecipientOrganisation } from '../lib/operations'
import type {
  AdvanceDetails,
  ChangePasswordInput,
  ContactInput,
  ContactMessageRecord,
  ManagedUser,
  CreateDonationInput,
  Donation,
  DonationStatus,
  ProfileInput,
  RevertDetails,
  Role,
  StaffDonationFilter,
  StaffDonationList,
  StatusEvent,
  User,
} from '../types'
import { ApiError, type ClothRelayApi } from './api'
import { DEMO_OPERATIONS_ACCOUNTS, seedIfNeeded } from './seed'

/** Mock-only user record. The password field never leaves this module. */
interface StoredUser extends User {
  password: string
}

type SessionScope = 'local' | 'temporary'

const CONTACT_PREFIX = 'MSG'

/** Mock mode sends no email, so it must not pretend a link was delivered or accept one. */
const MOCK_NO_EMAIL = 'Email links need the real backend (VITE_API_MODE=http). The mock sends no email.'

function delay(min = 140, max = 340): Promise<void> {
  const ms = min + Math.random() * (max - min)
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sanitize(user: StoredUser): User {
  const { password: _password, ...rest } = user
  return rest
}

/**
 * Mirrors the backend's role split (BACKEND/src/modules/donations/transitions.ts) so mock mode
 * behaves like the real thing. This is mock-only; the real UI asks the server (`nextAction`).
 */
const MOCK_ROLES_FOR_TARGET: Record<DonationStatus, readonly Role[]> = {
  Submitted: [],
  Verified: ['admin'],
  'Pickup Assigned': ['admin'],
  'Picked Up': ['pickup_staff', 'admin'],
  Delivered: ['pickup_staff', 'admin'],
}

const isStaffRole = (role: Role): boolean => role === 'pickup_staff' || role === 'admin'

/** Mock-only mirror of the backend's reverse order (BACKEND/src/modules/donations/transitions.ts). */
const MOCK_PREVIOUS: Record<DonationStatus, DonationStatus | null> = {
  Submitted: null,
  Verified: 'Submitted',
  'Pickup Assigned': 'Verified',
  'Picked Up': 'Pickup Assigned',
  Delivered: 'Picked Up',
}

function mockPreviousAction(status: DonationStatus, role: Role): { status: DonationStatus; permitted: boolean } | null {
  const previous = MOCK_PREVIOUS[status]
  return previous ? { status: previous, permitted: role === 'admin' } : null
}

function mockNextAction(status: DonationStatus, role: Role): { status: DonationStatus; permitted: boolean } | null {
  const next = STATUS_ORDER[STATUS_ORDER.indexOf(status) + 1]
  return next ? { status: next, permitted: MOCK_ROLES_FOR_TARGET[next].includes(role) } : null
}

/** Donor contact and next action are added for staff viewers only, exactly like the real API. */
function present(donation: Donation, viewer: StoredUser, users: StoredUser[]): Donation {
  const { donor: _donor, nextAction: _next, previousAction: _previous, ...rest } = donation
  const plain = { ...rest, timeline: presentTimeline(donation, viewer, users) }
  if (!isStaffRole(viewer.role)) return plain
  const owner = users.find((u) => u.id === donation.userId)
  return {
    ...plain,
    donor: { fullName: owner?.fullName ?? 'Unknown donor', phone: owner?.phone ?? '' },
    nextAction: mockNextAction(donation.status, viewer.role),
    previousAction: mockPreviousAction(donation.status, viewer.role),
  }
}

function loadUsers(): StoredUser[] {
  seedIfNeeded()
  const users = readJson<StoredUser[]>(STORAGE_KEYS.users, [])
  // Browsers seeded before the operations accounts existed get them added, without touching anything else.
  const missing = DEMO_OPERATIONS_ACCOUNTS.filter((account) => !users.some((u) => u.email === account.email))
  if (missing.length === 0) return users
  const added: StoredUser[] = missing.map((account, index) => ({
    id: `usr_demo_ops_${users.length + index + 1}`,
    fullName: account.fullName,
    email: account.email,
    phone: account.phone,
    role: account.role,
    defaultAddress: null,
    createdAt: new Date().toISOString(),
    password: account.password,
  }))
  const merged = [...users, ...added]
  writeJson(STORAGE_KEYS.users, merged)
  return merged
}

function saveUsers(users: StoredUser[]): void {
  writeJson(STORAGE_KEYS.users, users)
}

function loadDonations(): Donation[] {
  seedIfNeeded()
  return readJson<Donation[]>(STORAGE_KEYS.donations, [])
}

function saveDonations(donations: Donation[]): void {
  try {
    writeJson(STORAGE_KEYS.donations, donations)
  } catch {
    throw new ApiError('storage_full', 'Browser storage is full. Remove a few photos and try again.')
  }
}

function findSession(): { userId: string; scope: SessionScope } | null {
  const local = readJson<{ userId: string } | null>(STORAGE_KEYS.localSession, null)
  if (local?.userId) return { userId: local.userId, scope: 'local' }
  const temp = readSession<{ userId: string } | null>(STORAGE_KEYS.tempSession, null)
  if (temp?.userId) return { userId: temp.userId, scope: 'temporary' }
  return null
}

function openSession(userId: string, remember: boolean): void {
  closeSession()
  const payload = { userId }
  if (remember) writeJson(STORAGE_KEYS.localSession, payload)
  else writeSession(STORAGE_KEYS.tempSession, payload)
}

function closeSession(): void {
  removeKey(STORAGE_KEYS.localSession)
  removeSession(STORAGE_KEYS.tempSession)
}

function currentUserOrNull(): StoredUser | null {
  const session = findSession()
  if (!session) return null
  return loadUsers().find((u) => u.id === session.userId) ?? null
}

function requireUser(): StoredUser {
  const user = currentUserOrNull()
  if (!user) {
    throw new ApiError('invalid_credentials', 'Please sign in to continue.')
  }
  return user
}

function nextDonationId(userId: string): string {
  const counters = readJson<Record<string, number>>(STORAGE_KEYS.counter, {})
  const current = counters[userId] ?? 1000
  const next = current + 1
  counters[userId] = next
  writeJson(STORAGE_KEYS.counter, counters)
  return `DON-${next}`
}

/** `by` is the signed-in user doing the step; it is recorded only when the mock workflow really performs it. */
function makeEvent(status: StatusEvent['status'], note: string, by?: { fullName: string; role: Role }): StatusEvent {
  return { status, at: new Date().toISOString(), note, ...(by ? { actor: { name: by.fullName, role: by.role } } : {}) }
}

/** Same attribution rules as the real API: names for staff and for the person themself, role only otherwise. */
function presentTimeline(donation: Donation, viewer: StoredUser, users: StoredUser[]): StatusEvent[] {
  const owner = users.find((u) => u.id === donation.userId)
  return donation.timeline.map((event) => {
    // Older records: only a donation's own first event can be credited, to its owner. Anything else stays unrecorded.
    const actor =
      event.actor ??
      (event.status === 'Submitted' && !event.revertedFrom && owner ? { name: owner.fullName, role: owner.role } : undefined)
    if (!actor) return event
    const showName = actor.name !== undefined && (isStaffRole(viewer.role) || actor.role === 'donor')
    return { ...event, actor: showName ? actor : { role: actor.role } }
  })
}

export const mockApi: ClothRelayApi = {
  async signup(input) {
    await delay()
    const email = input.email.trim().toLowerCase()
    if (!isValidEmail(email)) {
      throw new ApiError('validation', 'Enter a valid email address.')
    }
    const users = loadUsers()
    if (users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError('email_taken', 'An account already exists with this email address.')
    }

    const user: StoredUser = {
      id: `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      fullName: input.fullName.trim(),
      email,
      phone: input.phone.trim(),
      role: 'donor',
      defaultAddress: null,
      createdAt: new Date().toISOString(),
      password: input.password,
    }
    users.push(user)
    saveUsers(users)
    openSession(user.id, true)
    return sanitize(user)
  },

  async login(input) {
    await delay()
    const email = input.email.trim().toLowerCase()
    const user = loadUsers().find((u) => u.email.toLowerCase() === email)
    if (!user) {
      throw new ApiError('invalid_credentials', 'No account found with this email address.')
    }
    if (user.password !== input.password) {
      throw new ApiError('invalid_credentials', 'That password does not match our records.')
    }
    openSession(user.id, input.remember)
    return sanitize(user)
  },

  async logout() {
    await delay(60, 140)
    closeSession()
  },

  async getCurrentUser() {
    await delay(80, 200)
    const user = currentUserOrNull()
    return user ? sanitize(user) : null
  },

  async updateProfile(input: ProfileInput) {
    await delay()
    const user = requireUser()
    const users = loadUsers()
    const index = users.findIndex((u) => u.id === user.id)
    const email = input.email.trim().toLowerCase()
    // Same rule as the server: changing the email needs the current password.
    if (email !== users[index].email.toLowerCase()) {
      if (!input.currentPassword) {
        throw new ApiError('validation', 'Enter your current password to change your email.', {
          currentPassword: 'Enter your current password to change your email.',
        })
      }
      if (input.currentPassword !== users[index].password) {
        throw new ApiError('invalid_credentials', 'Your current password is incorrect.')
      }
    }
    if (users.some((u, i) => i !== index && u.email.toLowerCase() === email)) {
      throw new ApiError('email_taken', 'That email is already used by another account.')
    }
    const updated: StoredUser = {
      ...users[index],
      fullName: input.fullName.trim(),
      email,
      phone: input.phone.trim(),
      defaultAddress: input.defaultAddress,
    }
    users[index] = updated
    saveUsers(users)
    return sanitize(updated)
  },

  async changePassword(input: ChangePasswordInput) {
    await delay()
    const user = requireUser()
    if (user.password !== input.currentPassword) {
      throw new ApiError('invalid_credentials', 'Your current password is incorrect.')
    }
    const users = loadUsers()
    const index = users.findIndex((u) => u.id === user.id)
    users[index] = { ...users[index], password: input.newPassword }
    saveUsers(users)
  },

  async requestPasswordReset(_email: string) {
    await delay()
    // The mock has no email and no reset tokens, so it must not pretend a reset link was sent.
    throw new ApiError('server', MOCK_NO_EMAIL)
  },

  async resetPassword() {
    await delay()
    throw new ApiError('server', MOCK_NO_EMAIL)
  },

  async verifyEmail() {
    await delay()
    throw new ApiError('server', MOCK_NO_EMAIL)
  },

  async resendVerificationEmail() {
    await delay()
    throw new ApiError('server', MOCK_NO_EMAIL)
  },

  async getDonations() {
    await delay()
    const user = requireUser()
    const users = loadUsers()
    return loadDonations()
      .filter((d) => d.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((d) => present(d, user, users))
  },

  async getDonation(id: string) {
    await delay()
    const user = requireUser()
    const donation = loadDonations().find((d) => d.id === id)
    // Owners, and pickup staff / admins (like the real API); nobody else.
    if (!donation || (donation.userId !== user.id && !isStaffRole(user.role))) return null
    return present(donation, user, loadUsers())
  },

  async createDonation(input: CreateDonationInput) {
    await delay(260, 520)
    const user = requireUser()
    const donations = loadDonations()
    const now = new Date().toISOString()
    const donation: Donation = {
      id: nextDonationId(user.id),
      userId: user.id,
      createdAt: now,
      items: [input.item],
      images: input.images,
      pickup: input.pickup,
      status: 'Submitted',
      timeline: [makeEvent('Submitted', 'Donation recorded from the donor dashboard.', user)],
      notes: input.notes.trim() || undefined,
    }
    donations.push(donation)
    saveDonations(donations)
    return present(donation, user, loadUsers())
  },

  async advanceDonationStatus(id: string, details?: AdvanceDetails) {
    await delay()
    const user = requireUser()
    // Same order of checks as the real API: the role first, then the donation, then the step.
    if (!isStaffRole(user.role)) throw new ApiError('forbidden', 'You do not have permission to do that.')
    const donations = loadDonations()
    const index = donations.findIndex((d) => d.id === id)
    if (index < 0) throw new ApiError('not_found', 'This donation could not be found.')

    const donation = donations[index]
    const action = mockNextAction(donation.status, user.role)
    if (!action) return present(donation, user, loadUsers())
    if (!action.permitted) throw new ApiError('forbidden', 'You do not have permission to do that.')

    const next = action.status
    let note = {
      Verified: 'Item list and photos reviewed.',
      'Pickup Assigned': 'Pickup slot reserved for your address.',
      'Picked Up': 'Collected and moved to the sorting centre.',
      Delivered: '',
    }[next as 'Verified' | 'Pickup Assigned' | 'Picked Up' | 'Delivered']
    if (next === 'Delivered') {
      const recipient = details?.recipientOrganisation ?? ''
      const problem = validateRecipientOrganisation(recipient)
      if (problem) throw new ApiError('validation', problem, { recipientOrganisation: problem })
      note = `Delivered to ${cleanRecipientOrganisation(recipient)}`
    }
    const updated: Donation = {
      ...donation,
      status: next,
      timeline: [...donation.timeline, makeEvent(next, note || 'Status updated.', user)],
    }
    donations[index] = updated
    saveDonations(donations)
    return present(updated, user, loadUsers())
  },

  async revertDonationStatus(id: string, details: RevertDetails) {
    await delay()
    const user = requireUser()
    // Same order of checks as the real API: role first, then the donation, then the stage.
    if (user.role !== 'admin') throw new ApiError('forbidden', 'You do not have permission to do that.')
    const donations = loadDonations()
    const index = donations.findIndex((d) => d.id === id)
    if (index < 0) throw new ApiError('not_found', 'This donation could not be found.')

    const donation = donations[index]
    if (donation.status !== details.expectedStatus) {
      throw new ApiError(
        'invalid_transition',
        `This donation is now "${donation.status}", not "${details.expectedStatus}". Refresh the page and review it before returning it to a previous stage.`,
      )
    }
    const previous = MOCK_PREVIOUS[donation.status]
    if (!previous) {
      throw new ApiError('invalid_transition', `A donation at "${donation.status}" has no earlier stage to return to.`)
    }

    const reason = details.reason?.replace(/\s+/g, ' ').trim()
    // History is append-only: the correction is a NEW event; no earlier event is changed or removed.
    const event: StatusEvent = {
      ...makeEvent(previous, `Returned to ${previous} from ${donation.status} by an administrator${reason ? `. Reason: ${reason}` : ''}`, user),
      revertedFrom: donation.status,
    }
    const updated: Donation = { ...donation, status: previous, timeline: [...donation.timeline, event] }
    donations[index] = updated
    saveDonations(donations)
    return present(updated, user, loadUsers())
  },

  async listStaffDonations(filter: StaffDonationFilter = {}) {
    await delay()
    const user = requireUser()
    if (!isStaffRole(user.role)) throw new ApiError('forbidden', 'You do not have permission to do that.')
    const users = loadUsers()
    const all = loadDonations()
    const matching = all
      .filter((d) => !filter.status || d.status === filter.status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100)
    const counts = Object.fromEntries(STATUS_ORDER.map((status) => [status, all.filter((d) => d.status === status).length])) as StaffDonationList['counts']
    return { donations: matching.slice(0, limit).map((d) => present(d, user, users)), total: matching.length, counts }
  },

  async listContactMessages(): Promise<ContactMessageRecord[]> {
    await delay()
    const user = requireUser()
    if (user.role !== 'admin') throw new ApiError('forbidden', 'You do not have permission to do that.')
    // Mock mode never stores contact messages (submitContact only returns a reference), so there is nothing to list.
    return []
  },

  // Role management needs the real backend: the mock has no owner account and nothing to manage.
  async listUsers(): Promise<ManagedUser[]> {
    await delay()
    const user = requireUser()
    if (user.role !== 'owner') throw new ApiError('forbidden', 'You do not have permission to do that.')
    throw new ApiError('server', 'Role management needs the real backend (VITE_API_MODE=http).')
  },

  async changeUserRole(): Promise<ManagedUser> {
    await delay()
    const user = requireUser()
    if (user.role !== 'owner') throw new ApiError('forbidden', 'You do not have permission to do that.')
    throw new ApiError('server', 'Role management needs the real backend (VITE_API_MODE=http).')
  },

  async submitContact(input: ContactInput) {
    await delay(400, 700)
    if (!isValidEmail(input.email)) {
      throw new ApiError('validation', 'Enter a valid email address.')
    }
    const reference = `${CONTACT_PREFIX}-${Math.floor(1000 + Math.random() * 9000)}`
    return { reference }
  },
}
