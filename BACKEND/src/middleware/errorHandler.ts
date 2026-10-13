import type { ErrorRequestHandler } from 'express'
import { MulterError } from 'multer'
import { ZodError } from 'zod'
import { AppError, type ErrorCode, type FieldErrors } from '../lib/errors.js'

interface ErrorBody {
  code: ErrorCode
  message: string
  fieldErrors?: FieldErrors
}

function fromZod(error: ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_'
    fieldErrors[key] ??= issue.message
  }
  return fieldErrors
}

/**
 * Single place errors become responses. Only `AppError` messages and validation
 * details reach the client; everything else is logged server-side and hidden.
 */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let status = 500
  let body: ErrorBody = { code: 'internal', message: 'Something went wrong.' }

  if (error instanceof AppError) {
    status = error.status
    body = { code: error.code, message: error.message, ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}) }
  } else if (error instanceof ZodError) {
    status = 400
    body = { code: 'validation', message: 'Please check the highlighted fields.', fieldErrors: fromZod(error) }
  } else if (error instanceof MulterError) {
    // Upload limits and malformed multipart bodies: fixed messages, never multer's own text.
    if (error.code === 'LIMIT_FILE_SIZE') {
      status = 413
      body = { code: 'validation', message: 'Each photo must be 10 MB or smaller.' }
    } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_PART_COUNT') {
      status = 400
      body = { code: 'validation', message: 'You can upload up to 6 photos at a time.' }
    } else {
      status = 400
      body = { code: 'validation', message: 'The upload could not be read. Send photos in the "photos" field.' }
    }
  } else if (error?.type === 'entity.parse.failed') {
    status = 400
    body = { code: 'validation', message: 'The request body is not valid JSON.' }
  } else if (error?.type === 'entity.too.large') {
    status = 413
    body = { code: 'validation', message: 'The request body is too large.' }
  } else {
    console.error(error)
  }

  res.status(status).json(body)
}
