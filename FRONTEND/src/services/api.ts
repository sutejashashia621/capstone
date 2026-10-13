import type {
  AdvanceDetails,
  ChangePasswordInput,
  ContactInput,
  CreateDonationInput,
  Donation,
  LoginInput,
  ProfileInput,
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
export interface RewovenApi {
  signup(input: SignupInput): Promise<User>
  login(input: LoginInput): Promise<User>
  logout(): Promise<void>
  getCurrentUser(): Promise<User | null>
  updateProfile(input: ProfileInput): Promise<User>
  changePassword(input: ChangePasswordInput): Promise<void>
  requestPasswordReset(email: string): Promise<{ accepted: boolean }>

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
}
