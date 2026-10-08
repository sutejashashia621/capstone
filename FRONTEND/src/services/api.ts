import type {
  ChangePasswordInput,
  ContactInput,
  CreateDonationInput,
  Donation,
  LoginInput,
  ProfileInput,
  SignupInput,
  User,
} from '../types'

export type ApiErrorCode =
  | 'invalid_credentials'
  | 'email_taken'
  | 'not_found'
  | 'storage_full'
  | 'validation'

export class ApiError extends Error {
  code: ApiErrorCode

  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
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
  advanceDonationStatus(id: string): Promise<Donation>

  submitContact(input: ContactInput): Promise<{ reference: string }>
}
