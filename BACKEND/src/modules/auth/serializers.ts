import type { Role, User } from '../../generated/prisma/client.js'

/** Public user shape; matches the frontend's `User` type. Never includes secrets. */
export interface PublicUser {
  id: string
  fullName: string
  email: string
  phone: string
  role: 'donor' | 'pickup_staff' | 'recipient_org' | 'admin' | 'owner'
  /** False until the person verifies their address; only then can they donate. */
  emailVerified: boolean
  defaultAddress: { house: string; area: string; city: string; state: string; pincode: string } | null
  createdAt: string
}

export const ROLE_LABELS: Record<Role, PublicUser['role']> = {
  DONOR: 'donor',
  PICKUP_STAFF: 'pickup_staff',
  RECIPIENT_ORG: 'recipient_org',
  ADMIN: 'admin',
  OWNER: 'owner',
}

export function toPublicUser(user: User): PublicUser {
  const hasAddress =
    user.addressHouse && user.addressArea && user.addressCity && user.addressState && user.addressPincode
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: ROLE_LABELS[user.role],
    emailVerified: user.emailVerifiedAt !== null,
    defaultAddress: hasAddress
      ? {
          house: user.addressHouse!,
          area: user.addressArea!,
          city: user.addressCity!,
          state: user.addressState!,
          pincode: user.addressPincode!,
        }
      : null,
    createdAt: user.createdAt.toISOString(),
  }
}
