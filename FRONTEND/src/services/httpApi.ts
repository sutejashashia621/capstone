import { STATUS_ORDER } from '../lib/options'
import type {
  AdvanceDetails,
  ChangePasswordInput,
  ContactInput,
  ContactMessageFilter,
  ContactMessageRecord,
  CreateDonationInput,
  Donation,
  LoginInput,
  ManagedUser,
  ProfileInput,
  RoleChangeInput,
  RevertDetails,
  SignupInput,
  StaffDonationFilter,
  StaffDonationList,
  User,
} from '../types'
import { ApiError, type ApiErrorCode, type ClothRelayApi } from './api'
import { apiUrl, resolveAssetUrl } from './config'
import { emitSessionExpired } from './sessionEvents'

/**
 * The real implementation of `ClothRelayApi`: talks to the Express backend under /api/v1.
 *
 * Rules this file follows:
 *  - It never falls back to mock data. A failed request is an error the UI must show.
 *  - Sessions are HttpOnly cookies set by the server; nothing is stored in localStorage, and
 *    requests are sent with `credentials: "include"` so the cookie travels.
 *  - Request bodies are built field by field, so UI-only fields (e.g. "confirm password")
 *    can never leak to the server, which rejects unknown properties.
 *  - Authorisation is the server's job: this adapter never "allows" an action by itself.
 */

export interface HttpApiOptions {
  /** Origin of the backend ("" = same origin, the recommended setup). */
  baseUrl: string
  /** Injection point for tests; defaults to the global fetch at call time. */
  fetchImpl?: typeof fetch
  /** Called when the server says the session is no longer valid. */
  onSessionExpired?: () => void
  timeoutMs?: number
  uploadTimeoutMs?: number
}

type AuthMode =
  /** The call needs a signed-in user: a 401 means the session ended. */
  | 'required'
  /** The call is only asking whether someone is signed in (a 401 is a normal answer). */
  | 'probe'
  /** Public call, or one that creates the session. */
  | 'public'

interface RequestOptions {
  json?: unknown
  form?: FormData
  auth?: AuthMode
  timeoutMs?: number
}

const KNOWN_CODES = new Set<ApiErrorCode>([
  'invalid_credentials',
  'email_taken',
  'not_found',
  'validation',
  'unauthenticated',
  'forbidden',
  'rate_limited',
  'conflict',
  'invalid_transition',
  'invalid_token',
  'email_not_verified',
  'email_failed',
])

const MAX_PHOTOS = 6

const MESSAGES = {
  network: 'Could not reach the server. Check your connection and try again.',
  timeout: 'The server took too long to respond. Please try again.',
  server: 'The server ran into a problem. Please try again in a moment.',
  unreadable: 'The server sent a response this page could not read.',
  unexpected: 'The server sent an unexpected response.',
  rateLimited: 'Too many attempts. Please wait a few minutes and try again.',
  unauthenticated: 'Please sign in to continue.',
  forbidden: 'You do not have permission to do that.',
  notFound: 'That could not be found.',
  photoUnreadable: 'One of the photos could not be read. Remove it and add it again.',
  tooManyPhotos: `You can attach up to ${MAX_PHOTOS} photos per donation.`,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readFieldErrors(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined
  const entries = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

/** Turns a failed response into an ApiError without ever echoing raw response text. */
function toApiError(status: number, body: unknown): ApiError {
  if (isRecord(body) && typeof body.code === 'string' && typeof body.message === 'string') {
    const code = body.code as ApiErrorCode
    if (KNOWN_CODES.has(code)) {
      const fieldErrors = readFieldErrors(body.fieldErrors)
      // The backend's summary for validation errors is generic; the first field message is useful.
      const first = fieldErrors ? Object.values(fieldErrors)[0] : undefined
      return new ApiError(code, code === 'validation' && first ? first : body.message, fieldErrors)
    }
  }
  if (status === 401) return new ApiError('unauthenticated', MESSAGES.unauthenticated)
  if (status === 403) return new ApiError('forbidden', MESSAGES.forbidden)
  if (status === 404) return new ApiError('not_found', MESSAGES.notFound)
  if (status === 429) return new ApiError('rate_limited', MESSAGES.rateLimited)
  if (status >= 500) return new ApiError('server', MESSAGES.server)
  return new ApiError('server', MESSAGES.unexpected)
}

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Converts one of the UI's photo data URLs back into bytes for upload. */
function dataUrlToBlob(dataUrl: string): { blob: Blob; extension: string } {
  const comma = dataUrl.indexOf(',')
  const header = comma > 0 ? dataUrl.slice(5, comma) : ''
  if (!dataUrl.startsWith('data:') || !header.endsWith(';base64')) {
    throw new ApiError('validation', MESSAGES.photoUnreadable)
  }
  const mime = header.slice(0, -';base64'.length) || 'application/octet-stream'
  let binary: string
  try {
    binary = atob(dataUrl.slice(comma + 1))
  } catch {
    throw new ApiError('validation', MESSAGES.photoUnreadable)
  }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { blob: new Blob([bytes as BlobPart], { type: mime }), extension: EXTENSIONS[mime] ?? 'bin' }
}

export function createHttpApi(options: HttpApiOptions): ClothRelayApi {
  const { baseUrl } = options
  const timeoutMs = options.timeoutMs ?? 30_000
  const uploadTimeoutMs = options.uploadTimeoutMs ?? 120_000
  const notifyExpired = options.onSessionExpired ?? emitSessionExpired

  /** Photos already uploaded for a donation that has not been created yet (data URL -> photo id). */
  const uploaded = new Map<string, string>()

  async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T | undefined> {
    const doFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? timeoutMs)

    const headers: Record<string, string> = { Accept: 'application/json' }
    let body: BodyInit | undefined
    if (opts.form) {
      body = opts.form // the browser sets the multipart boundary itself
    } else if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.json)
    }

    try {
      let response: Response
      try {
        response = await doFetch(apiUrl(baseUrl, path), {
          method,
          headers,
          body,
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        })
      } catch {
        throw new ApiError('network', controller.signal.aborted ? MESSAGES.timeout : MESSAGES.network)
      }

      let text: string
      try {
        text = await response.text()
      } catch {
        throw new ApiError('network', controller.signal.aborted ? MESSAGES.timeout : MESSAGES.network)
      }

      if (response.ok) {
        if (response.status === 204 || text === '') return undefined
        try {
          return JSON.parse(text) as T
        } catch {
          throw new ApiError('server', MESSAGES.unreadable)
        }
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = undefined
      }
      const error = toApiError(response.status, parsed)
      if (error.code === 'unauthenticated' && opts.auth === 'required') notifyExpired()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  const required = <T>(method: string, path: string, opts: RequestOptions = {}) =>
    request<T>(method, path, { ...opts, auth: 'required' })
  const open = <T>(method: string, path: string, opts: RequestOptions = {}) =>
    request<T>(method, path, { ...opts, auth: 'public' })

  const normalize = (donation: Donation): Donation => ({
    ...donation,
    images: donation.images.map((url) => resolveAssetUrl(baseUrl, url)),
  })

  /** Uploads photos that are not on the server yet, returning one id per input, in order. */
  async function ensureUploaded(images: string[]): Promise<string[]> {
    if (images.length > MAX_PHOTOS) throw new ApiError('validation', MESSAGES.tooManyPhotos)
    const missing = images.filter((image) => !uploaded.has(image))
    if (missing.length > 0) {
      const form = new FormData()
      missing.forEach((image, index) => {
        const { blob, extension } = dataUrlToBlob(image)
        form.append('photos', blob, `photo-${index + 1}.${extension}`)
      })
      const result = await required<{ photos: { id: string }[] }>('POST', '/photos', { form, timeoutMs: uploadTimeoutMs })
      const photos = result?.photos
      if (!photos || photos.length !== missing.length) throw new ApiError('server', MESSAGES.unreadable)
      missing.forEach((image, index) => uploaded.set(image, photos[index]!.id))
    }
    return images.map((image) => uploaded.get(image)!)
  }

  const donationBody = (input: CreateDonationInput, photoIds: string[]) => ({
    items: [
      {
        type: input.item.type,
        gender: input.item.gender,
        ageGroup: input.item.ageGroup,
        size: input.item.size,
        condition: input.item.condition,
        quantity: input.item.quantity,
        description: input.item.description,
      },
    ],
    pickup: {
      address: {
        house: input.pickup.address.house,
        area: input.pickup.address.area,
        city: input.pickup.address.city,
        state: input.pickup.address.state,
        pincode: input.pickup.address.pincode,
      },
      instructions: input.pickup.instructions,
      preferredDate: input.pickup.preferredDate,
      timeSlot: input.pickup.timeSlot,
    },
    notes: input.notes,
    photoIds,
  })

  const api: ClothRelayApi = {
    async signup(input: SignupInput) {
      const data = await open<{ user: User }>('POST', '/auth/signup', {
        json: { fullName: input.fullName, email: input.email, phone: input.phone, password: input.password },
      })
      return data!.user
    },

    async login(input: LoginInput) {
      const data = await open<{ user: User }>('POST', '/auth/login', {
        json: { email: input.email, password: input.password, remember: input.remember },
      })
      return data!.user
    },

    async logout() {
      await open<void>('POST', '/auth/logout')
    },

    async getCurrentUser() {
      try {
        const data = await request<{ user: User }>('GET', '/auth/me', { auth: 'probe' })
        return data!.user
      } catch (error) {
        // Signed out is a normal answer. Anything else (network, server) is a real error.
        if (error instanceof ApiError && error.code === 'unauthenticated') return null
        throw error
      }
    },

    async updateProfile(input: ProfileInput) {
      const address = input.defaultAddress
      const data = await required<{ user: User }>('PATCH', '/users/me', {
        json: {
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          defaultAddress: address
            ? { house: address.house, area: address.area, city: address.city, state: address.state, pincode: address.pincode }
            : null,
          // Only sent when given (the server requires it for an email change and ignores it otherwise).
          ...(input.currentPassword ? { currentPassword: input.currentPassword } : {}),
        },
      })
      return data!.user
    },

    async changePassword(input: ChangePasswordInput) {
      await required<void>('POST', '/auth/password/change', {
        json: { currentPassword: input.currentPassword, newPassword: input.newPassword },
      })
    },

    async requestPasswordReset(email: string) {
      const data = await open<{ accepted: boolean; delivery?: unknown }>('POST', '/auth/password/forgot', { json: { email } })
      const delivery = data?.delivery === 'email' || data?.delivery === 'console' || data?.delivery === 'none' ? data.delivery : undefined
      return { accepted: true, ...(delivery ? { delivery } : {}) }
    },

    async resetPassword(token: string, newPassword: string) {
      await open<void>('POST', '/auth/password/reset', { json: { token, newPassword } })
    },

    async verifyEmail(token: string) {
      await open<void>('POST', '/auth/email/verify', { json: { token } })
    },

    async resendVerificationEmail() {
      const data = await required<{ sent: boolean; alreadyVerified: boolean }>('POST', '/auth/email/resend')
      return { sent: Boolean(data?.sent), alreadyVerified: Boolean(data?.alreadyVerified) }
    },

    async getDonations() {
      const data = await required<{ donations: Donation[] }>('GET', '/donations')
      return data!.donations.map(normalize)
    },

    async getDonation(id: string) {
      try {
        const data = await required<{ donation: Donation }>('GET', `/donations/${encodeURIComponent(id)}`)
        return normalize(data!.donation)
      } catch (error) {
        if (error instanceof ApiError && error.code === 'not_found') return null
        throw error
      }
    },

    async createDonation(input: CreateDonationInput) {
      const send = async () => {
        const photoIds = await ensureUploaded(input.images)
        return required<{ donation: Donation }>('POST', '/donations', { json: donationBody(input, photoIds) })
      }

      let data: { donation: Donation } | undefined
      try {
        data = await send()
      } catch (error) {
        // Photos uploaded earlier may have expired or been discarded: upload them again, once.
        if (error instanceof ApiError && error.fieldErrors?.photoIds && input.images.some((image) => uploaded.has(image))) {
          input.images.forEach((image) => uploaded.delete(image))
          data = await send()
        } else {
          throw error
        }
      }
      // The photos now belong to the donation; forget them so they are never reused.
      input.images.forEach((image) => uploaded.delete(image))
      return normalize(data!.donation)
    },

    /**
     * Asks the SERVER to move the donation to its next stage. Only pickup staff and admins are
     * allowed to; for anyone else the server answers 403 and that error is shown as is.
     */
    async advanceDonationStatus(id: string, details?: AdvanceDetails) {
      const current = await api.getDonation(id)
      if (!current) throw new ApiError('not_found', 'This donation could not be found.')
      // The server says what comes next (nextAction). The fallback keeps older responses working.
      if (current.nextAction === null) return current
      const next = current.nextAction?.status ?? STATUS_ORDER[STATUS_ORDER.indexOf(current.status) + 1]
      if (!next) return current
      const data = await required<{ donation: Donation }>('POST', `/donations/${encodeURIComponent(id)}/status`, {
        json: {
          status: next,
          // Only sent for delivery; the server rejects it for every other stage, and requires it here.
          ...(next === 'Delivered' && details?.recipientOrganisation !== undefined
            ? { recipientOrganisation: details.recipientOrganisation }
            : {}),
        },
      })
      return normalize(data!.donation)
    },

    /**
     * Sends exactly what the administrator confirmed (`expectedStatus`) and nothing else: it deliberately
     * does NOT re-read the donation first, because that would hide a stale page. The server compares the
     * stage and refuses the change if the donation has moved (409).
     */
    async revertDonationStatus(id: string, details: RevertDetails) {
      const reason = details.reason?.trim()
      const data = await required<{ donation: Donation }>('POST', `/donations/${encodeURIComponent(id)}/revert`, {
        json: { expectedStatus: details.expectedStatus, ...(reason ? { reason } : {}) },
      })
      return normalize(data!.donation)
    },

    async listStaffDonations(filter: StaffDonationFilter = {}) {
      const query = new URLSearchParams()
      if (filter.status) query.set('status', filter.status)
      if (filter.limit !== undefined) query.set('limit', String(filter.limit))
      const suffix = query.size > 0 ? `?${query.toString()}` : ''
      const data = await required<StaffDonationList>('GET', `/staff/donations${suffix}`)
      return { ...data!, donations: data!.donations.map(normalize) }
    },

    async listContactMessages(filter: ContactMessageFilter = {}) {
      const query = new URLSearchParams()
      if (filter.reference) query.set('reference', filter.reference)
      if (filter.limit !== undefined) query.set('limit', String(filter.limit))
      const suffix = query.size > 0 ? `?${query.toString()}` : ''
      try {
        const data = await required<{ messages: ContactMessageRecord[] }>('GET', `/admin/messages${suffix}`)
        return data!.messages
      } catch (error) {
        // The server answers 404 for a reference nobody used; to the page that is simply "no match".
        if (filter.reference && error instanceof ApiError && error.code === 'not_found') return []
        throw error
      }
    },

    async listUsers(filter: { q?: string } = {}) {
      const query = new URLSearchParams()
      if (filter.q) query.set('q', filter.q)
      const suffix = query.size > 0 ? `?${query.toString()}` : ''
      const data = await required<{ users: ManagedUser[] }>('GET', `/owner/users${suffix}`)
      return data!.users
    },

    async changeUserRole(userId: string, input: RoleChangeInput) {
      const data = await required<{ user: ManagedUser }>('POST', `/owner/users/${encodeURIComponent(userId)}/role`, {
        json: { role: input.role, password: input.password },
      })
      return data!.user
    },

    async submitContact(input: ContactInput) {
      const data = await open<{ reference: string }>('POST', '/contact', {
        json: { name: input.name, email: input.email, subject: input.subject, message: input.message },
      })
      return { reference: data!.reference }
    },
  }

  return api
}
