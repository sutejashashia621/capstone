import type { RewovenApi } from './api'
import { mockApi } from './mockApi'

export { ApiError, type ApiErrorCode } from './api'
export type { RewovenApi } from './api'
export { DEMO_CREDENTIALS } from './seed'

/**
 * The UI imports `api` from this module only. To move onto the real backend,
 * implement `RewovenApi` against HTTP endpoints and assign it here — no
 * component changes required.
 */
export const api: RewovenApi = mockApi
