import type { Address, ContactInput, LoginInput, SignupInput } from '../types'
import { todayIso } from './options'

export type Errors<T> = Partial<Record<keyof T, string>>

/** No whitespace or control characters anywhere in the address (mirrors the backend). */
export const EMAIL_PATTERN = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]{2,}$/u

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}

/** Unicode letters and combining marks, plus spaces, periods, hyphens and apostrophes; must start with a letter. Rejects numbers. */
export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u
export const NAME_MESSAGE = 'Enter a valid name using letters only (spaces, hyphens and apostrophes are fine).'

export function validateSignup(input: SignupInput & { confirm: string; terms: boolean }): Errors<
  SignupInput & { confirm: string; terms: boolean }
> {
  const errors: Errors<SignupInput & { confirm: string; terms: boolean }> = {}

  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).'
  } else if (!NAME_PATTERN.test(input.fullName.trim())) {
    errors.fullName = NAME_MESSAGE
  }
  if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.'
  }
  if (!isValidPhone(input.phone)) {
    errors.phone = 'Enter a valid phone number with 10–15 digits.'
  }
  if (input.password.length < 8) {
    errors.password = 'Use at least 8 characters.'
  } else if (!/[a-zA-Z]/.test(input.password) || !/\d/.test(input.password)) {
    errors.password = 'Include at least one letter and one number.'
  }
  if (input.confirm !== input.password) {
    errors.confirm = 'Passwords do not match.'
  }
  if (!input.terms) {
    errors.terms = 'Please accept the terms to continue.'
  }
  return errors
}

export function validateLogin(input: LoginInput): Errors<LoginInput> {
  const errors: Errors<LoginInput> = {}
  if (!isValidEmail(input.email)) errors.email = 'Enter a valid email address.'
  if (!input.password) errors.password = 'Enter your password.'
  return errors
}

export function validateContact(input: ContactInput): Errors<ContactInput> {
  const errors: Errors<ContactInput> = {}
  if (input.name.trim().length < 2) errors.name = 'Please enter your name.'
  if (!isValidEmail(input.email)) errors.email = 'Enter a valid email address.'
  if (input.subject.trim().length < 3) errors.subject = 'Add a short subject.'
  if (input.message.trim().length < 15) errors.message = 'Tell us a little more (15+ characters).'
  return errors
}

export function validateAddress(address: Address): Errors<Address> {
  const errors: Errors<Address> = {}
  if (address.house.trim().length < 3) errors.house = 'Enter the house or building details.'
  if (address.area.trim().length < 2) errors.area = 'Enter the area or locality.'
  if (address.city.trim().length < 2) errors.city = 'Enter the city.'
  if (address.state.trim().length < 2) errors.state = 'Select the state.'
  if (!/^\d{6}$/.test(address.pincode.trim())) errors.pincode = 'PIN code must be 6 digits.'
  return errors
}

export function validatePickupDate(date: string): string | undefined {
  if (!date) return 'Choose a preferred pickup date.'
  if (date < todayIso()) return 'Pickup date cannot be in the past.'
  return undefined
}

export function hasErrors<T>(errors: Errors<T>): boolean {
  return Object.values(errors).some(Boolean)
}
