import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { readApiConfig } from './src/services/config.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Where the dev and preview servers forward "/api" requests. This mirrors production, where the
  // host (e.g. a Netlify rewrite) forwards "/api/*" to the backend, so the browser only ever talks
  // to one origin and the session cookie stays first-party. Unused when VITE_API_MODE is "mock".
  const env = loadEnv(mode, process.cwd(), '')
  // Validate the API settings with the same function the app uses, so a mistyped VITE_API_MODE
  // or VITE_API_BASE_URL stops the build / dev server with a clear message instead of producing
  // an app that fails (or worse, quietly picks a different API) in the browser.
  readApiConfig(env, mode === 'production')
  const apiTarget = env.VITE_DEV_API_TARGET || 'http://localhost:4000'
  const proxy = { '/api': { target: apiTarget, changeOrigin: false } }

  return {
    server: { proxy },
    preview: { proxy },
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          advancedChunks: {
            groups: [
              { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'router-vendor', test: /node_modules[\\/]react-router/ },
              { name: 'icons-vendor', test: /node_modules[\\/]@phosphor-icons[\\/]/ },
            ],
          },
        },
      },
    },
  }
})
