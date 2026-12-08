/** Machine-readable error codes. The first five match the frontend's ApiErrorCode. */
export type ErrorCode =
  | 'invalid_credentials'
  | 'email_taken'
  | 'not_found'
  | 'validation'
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid_transition'
  | 'conflict'
  | 'invalid_token'
  | 'email_not_verified'
  | 'email_failed'
  | 'rate_limited'
  | 'internal'

export type FieldErrors = Record<string, string>

/** An error that is safe to show to the client. Anything else becomes a generic 500. */
export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly fieldErrors: FieldErrors | undefined

  constructor(status: number, code: ErrorCode, message: string, fieldErrors?: FieldErrors) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export const errors = {
  invalidCredentials: () => new AppError(401, 'invalid_credentials', 'Incorrect email or password.'),
  wrongCurrentPassword: () => new AppError(400, 'invalid_credentials', 'Your current password is incorrect.'),
  emailTaken: () => new AppError(409, 'email_taken', 'An account already exists with this email address.'),
  unauthenticated: () => new AppError(401, 'unauthenticated', 'Please sign in to continue.'),
  forbidden: () => new AppError(403, 'forbidden', 'You do not have permission to do that.'),
  invalidTransition: (message: string) => new AppError(409, 'invalid_transition', message),
  /** One message for unknown, expired and already-used links (password reset AND email verification), so none can be told apart. */
  invalidToken: () => new AppError(400, 'invalid_token', 'This link is invalid or has expired. Please request a new one.'),
  emailNotVerified: () =>
    new AppError(403, 'email_not_verified', 'Please verify your email address first. Check your inbox, or request a new link.'),
  /** The provider refused or could not be reached. Never reported as sent. */
  emailFailed: () => new AppError(503, 'email_failed', 'We could not send the email right now. Please try again in a few minutes.'),
  conflict: (message: string) => new AppError(409, 'conflict', message),
  notFound: (message = 'Not found.') => new AppError(404, 'not_found', message),
  rateLimited: () => new AppError(429, 'rate_limited', 'Too many attempts. Please wait a few minutes and try again.'),
}
