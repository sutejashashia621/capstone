import { STORAGE_KEYS, readJson, readSession, removeKey, removeSession, writeJson, writeSession } from '../lib/storage'
import { isValidEmail } from '../lib/validation'
import { STATUS_ORDER } from '../lib/options'
import type {
  ChangePasswordInput,
  ContactInput,
  CreateDonationInput,
  Donation,
  ProfileInput,
  StatusEvent,
  User,
} from '../types'
import { ApiError, type RewovenApi } from './api'
import { seedIfNeeded } from './seed'

/** Mock-only user record. The password field never leaves this module. */
interface StoredUser extends User {
  password: string
}

type SessionScope = 'local' | 'temporary'

const CONTACT_PREFIX = 'MSG'

function delay(min = 140, max = 340): Promise<void> {
  const ms = min + Math.random() * (max - min)
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sanitize(user: StoredUser): User {
  const { password: _password, ...rest } = user
  return rest
}

function loadUsers(): StoredUser[] {
  seedIfNeeded()
  return readJson<StoredUser[]>(STORAGE_KEYS.users, [])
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

function makeEvent(status: StatusEvent['status'], note: string): StatusEvent {
  return { status, at: new Date().toISOString(), note }
}

export const mockApi: RewovenApi = {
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
    // Always resolves so the UI never reveals which email addresses exist.
    return { accepted: true }
  },

  async getDonations() {
    await delay()
    const user = requireUser()
    return loadDonations()
      .filter((d) => d.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async getDonation(id: string) {
    await delay()
    const user = requireUser()
    const donation = loadDonations().find((d) => d.id === id)
    if (!donation || donation.userId !== user.id) return null
    return donation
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
      timeline: [makeEvent('Submitted', 'Donation recorded from the donor dashboard.')],
      notes: input.notes.trim() || undefined,
    }
    donations.push(donation)
    saveDonations(donations)
    return donation
  },

  async advanceDonationStatus(id: string) {
    await delay()
    const user = requireUser()
    const donations = loadDonations()
    const index = donations.findIndex((d) => d.id === id && d.userId === user.id)
    if (index < 0) throw new ApiError('not_found', 'This donation could not be found.')

    const donation = donations[index]
    const position = STATUS_ORDER.indexOf(donation.status)
    if (position >= STATUS_ORDER.length - 1) return donation

    const next = STATUS_ORDER[position + 1]
    const notes: Record<string, string> = {
      Verified: 'Item list and photos reviewed.',
      'Pickup Assigned': 'Pickup slot reserved for your address.',
      'Picked Up': 'Collected and moved to the sorting centre.',
      Delivered: 'Sample record — handed to a recipient organisation.',
    }
    const updated: Donation = {
      ...donation,
      status: next,
      timeline: [...donation.timeline, makeEvent(next, notes[next] ?? 'Status updated.')],
    }
    donations[index] = updated
    saveDonations(donations)
    return updated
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
