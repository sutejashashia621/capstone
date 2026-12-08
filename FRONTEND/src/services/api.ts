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

export type ApiErrorCode =
  | 'invalid_credentials'
  | 'email_taken'
  | 'not_found'
  | 'storage_full'
  | 'validation'
  // Added for the real backend (the mock never raises these):
  | 'unauthenticated'
  | 'forbidden'
  | 'rate_limited'
  | 'conflict'
  | 'invalid_transition'
  | 'invalid_token'
  | 'email_not_verified'
  | 'email_failed'
  | 'network'
  | 'server'

export class ApiError extends Error {
  code: ApiErrorCode
  /** Per-field messages from the backend's validation errors, keyed like "pickup.address.pincode". */
  fieldErrors: Record<string, string> | undefined

  constructor(code: ApiErrorCode, message: string, fieldErrors?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

/**
 * The single surface the UI talks to. Today it is backed by localStorage
 * (see mockApi.ts); swapping in a REST/GraphQL client later only requires
 * providing another implementation of this interface in services/index.ts.
 */
export interface ClothRelayApi {
  signup(input: SignupInput): Promise<User>
  login(input: LoginInput): Promise<User>
  logout(): Promise<void>
  getCurrentUser(): Promise<User | null>
  updateProfile(input: ProfileInput): Promise<User>
  changePassword(input: ChangePasswordInput): Promise<void>
  /**
   * Always resolves the same way for any address (no account enumeration). `delivery` says how this server sends
   * links: by email, to the development console, or not at all (no email provider configured).
   */
  requestPasswordReset(email: string): Promise<{ accepted: boolean; delivery?: 'email' | 'console' | 'none' }>
  /** Completes a reset with the token from the emailed link. Does not sign anyone in. */
  resetPassword(token: string, newPassword: string): Promise<void>
  /** Confirms the address with the token from the emailed link (works signed in or out). */
  verifyEmail(token: string): Promise<void>
  /** Signed in only: emails a new verification link to the account's current address. Throws if it could not be sent. */
  resendVerificationEmail(): Promise<{ sent: boolean; alreadyVerified: boolean }>

  getDonations(): Promise<Donation[]>
  getDonation(id: string): Promise<Donation | null>
  createDonation(input: CreateDonationInput): Promise<Donation>
  /** Pickup staff / admins only (the server enforces it). "Delivered" needs `details.recipientOrganisation`. */
  advanceDonationStatus(id: string, details?: AdvanceDetails): Promise<Donation>
  /**
   * Administrators only: returns a donation to its immediately previous stage (a correction for a
   * mistaken advance). Must carry the stage the admin saw; a stale request is refused, never applied.
   */
  revertDonationStatus(id: string, details: RevertDetails): Promise<Donation>
  /** Pickup staff / admins only: every donor's donations, oldest first. */
  listStaffDonations(filter?: StaffDonationFilter): Promise<StaffDonationList>

  submitContact(input: ContactInput): Promise<{ reference: string }>
  /** Administrators only (the server enforces it): Contact Us submissions, newest first. An unknown reference gives []. */
  listContactMessages(filter?: ContactMessageFilter): Promise<ContactMessageRecord[]>
  /** The owner only (the server enforces it): people and their roles, optionally filtered by name or email. */
  listUsers(filter?: { q?: string }): Promise<ManagedUser[]>
  /** The owner only: changes one person's role. Needs the owner's own password; the server decides everything else. */
  changeUserRole(userId: string, input: RoleChangeInput): Promise<ManagedUser>
}
