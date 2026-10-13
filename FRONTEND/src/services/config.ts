/**
 * Which API the app talks to, decided once from build-time environment variables:
 *
 *   VITE_API_MODE      "mock" (default) = in-browser demo data; "http" = the real backend.
 *   VITE_API_BASE_URL  Optional origin of the backend, e.g. "https://api.example.com".
 *                      Leave empty to call the same origin ("/api/v1/..."), which is the
 *                      recommended setup: Vite's dev proxy locally, a Netlify rewrite in
 *                      production, so the session cookie stays first-party.
 *
 * A mistyped value throws instead of quietly choosing the mock, so a misconfigured
 * deployment fails loudly rather than appearing to work on fake data.
 */
export type ApiMode = 'mock' | 'http'

export interface ApiConfig {
  mode: ApiMode
  /** Origin only, no trailing slash. Empty string means "same origin". */
  baseUrl: string
}

export interface ApiEnv {
  VITE_API_MODE?: string | undefined
  VITE_API_BASE_URL?: string | undefined
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export function readApiConfig(env: ApiEnv, production = false): ApiConfig {
  const rawMode = (env.VITE_API_MODE ?? '').trim().toLowerCase()
  if (rawMode !== '' && rawMode !== 'mock' && rawMode !== 'http') {
    throw new Error(`Invalid VITE_API_MODE "${env.VITE_API_MODE}". Use "mock" or "http".`)
  }
  const mode: ApiMode = rawMode === 'http' ? 'http' : 'mock'

  const rawBase = (env.VITE_API_BASE_URL ?? '').trim()
  if (rawBase === '') return { mode, baseUrl: '' }

  let url: URL
  try {
    url = new URL(rawBase)
  } catch {
    throw new Error(`Invalid VITE_API_BASE_URL "${rawBase}". Use an origin such as "https://api.example.com".`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('VITE_API_BASE_URL must start with http:// or https://.')
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || url.username !== '') {
    throw new Error('VITE_API_BASE_URL must be an origin only (no path, query or credentials). "/api/v1" is added for you.')
  }
  if (mode === 'http' && production && url.protocol !== 'https:' && !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error('VITE_API_BASE_URL must use https:// in a production build.')
  }
  return { mode, baseUrl: url.origin }
}

export const API_PREFIX = '/api/v1'

export const apiUrl = (baseUrl: string, path: string): string => `${baseUrl}${API_PREFIX}${path}`

/**
 * The backend returns photo links as site-relative paths ("/api/v1/photos/<id>"). When the API
 * lives on another origin they must point there; with a same-origin setup they are used as is.
 */
export function resolveAssetUrl(baseUrl: string, url: string): string {
  return url.startsWith('/') && !url.startsWith('//') ? `${baseUrl}${url}` : url
}
