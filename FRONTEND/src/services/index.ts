import type { ClothRelayApi } from './api'
import { readApiConfig } from './config'
import { createHttpApi } from './httpApi'
import { mockApi } from './mockApi'

export { ApiError, type ApiErrorCode } from './api'
export type { ClothRelayApi } from './api'
export { DEMO_CREDENTIALS } from './seed'
export { onSessionExpired } from './sessionEvents'

/**
 * The UI imports `api` from this module only. Which implementation it gets is chosen once, from
 * VITE_API_MODE (see config.ts): "mock" keeps everything in the browser, "http" uses the backend.
 * The two are never mixed, and a failing real request is never answered with mock data.
 */
const config = readApiConfig(import.meta.env, import.meta.env.PROD)

export const API_MODE = config.mode
export const isMockApi = config.mode === 'mock'

/** The demo-account helper only makes sense where that account exists: mock mode, or local development. */
export const SHOW_DEMO_LOGIN = isMockApi || import.meta.env.DEV

if (isMockApi) {
  const note = 'ClothRelay is running on the in-browser MOCK API (VITE_API_MODE is not "http"). Nothing is sent to a server.'
  if (import.meta.env.PROD) console.warn(note)
  else console.info(note)
}

export const api: ClothRelayApi = isMockApi ? mockApi : createHttpApi({ baseUrl: config.baseUrl })
