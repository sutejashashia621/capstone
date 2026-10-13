/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "mock" (default) or "http". See src/services/config.ts. */
  readonly VITE_API_MODE?: string
  /** Optional backend origin; empty means same-origin. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
