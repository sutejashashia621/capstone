# ClothRelay — Frontend

Donor-facing front end for **ClothRelay**, a clothing donation and redistribution platform (CSET400C).
React + TypeScript + Vite + Tailwind CSS v4. By default all data runs against a mock API in the
browser, so the app is fully explorable without a backend. Set `VITE_API_MODE=http` to use the real
backend instead (see "Using the real backend" below).

## Commands

```bash
npm install
npm run dev        # local dev server
npm run build      # typecheck (tsc -b) + production build to dist/
npm run preview    # serve the production build
npm run lint       # oxlint
npm run typecheck  # tsc -b
npm run smoke      # build, then run the end-to-end smoke test in headless Chromium (mock API)
npm test           # unit tests for the HTTP API adapter (vitest)
npm run e2e:http   # end-to-end test against the REAL backend + rewoven_test (see below)
```

`npm run smoke` needs Playwright's Chromium build cached at
`~/Library/Caches/ms-playwright/chromium_headless_shell-*` (already present on this machine).

## Demo account

```
meera.iyer@rewoven.demo / demo1234
```

Seeded with four donations (`DON-1001` … `DON-1004`) covering every status. The login screen has a
"Use demo credentials" helper. New sign-ups start at `DON-1005`.

Operations demo accounts (the same in mock mode and in the backend's development seed):

| Role | E-mail | Password |
|---|---|---|
| Administrator | `admin@rewoven.demo` | `admin1234` |
| Pickup staff | `staff@rewoven.demo` | `staff1234` |

Staff and admins get an **Operations** menu item: every donor's donations, oldest first, filterable by stage.
Each opens the donation details page, which shows the donor's name and phone and offers only the next step the
server says that role may perform (administrators verify and assign pickups; pickup staff collect and deliver).
Marking a donation delivered asks for the recipient organisation, which appears in the timeline.

## Routes

| Area | Paths |
| --- | --- |
| Marketing | `/`, `/how-it-works`, `/about`, `/contact` |
| Auth | `/login`, `/signup`, `/forgot-password` |
| App (auth required) | `/app`, `/app/donate`, `/app/donate/confirmation/:id`, `/app/donations`, `/app/donations/:id`, `/app/profile` |

Unknown paths render a 404 page.

## How the mock backend works

- `src/services/index.ts` is the single seam: `export const api: RewovenApi = mockApi`.
  Swapping in a real backend means implementing `RewovenApi` (`src/services/api.ts`) against HTTP
  and changing that one export.
- `src/services/mockApi.ts` keeps users, donations, sessions and counters in `localStorage`
  (session in `sessionStorage` when "remember me" is off) and simulates latency.
- `src/services/seed.ts` seeds the demo account on first load.
- Photos are resized to data URLs in the browser (`src/lib/image.ts`) and never uploaded.

## Structure

```
src/
  components/   brand (logo, garment icons/tags, hero + empty art), ui kit, donation widgets, bits/ (motion), layouts (PublicLayout, AuthLayout, AppShell)
  context/      auth-context.ts (context + useAuth), AuthProvider.tsx
  lib/          formatting, validation, storage, hooks, style helpers, garment artwork
  pages/        public/ (marketing + auth), app/ (dashboard, donations, donate wizard, profile)
  services/     api interface, mock implementation, seed data
  types/        shared domain types
```

## Visual identity

Editorial sustainable-fashion system, defined as Tailwind v4 tokens in `src/index.css`
(`@theme`): warm paper surfaces (`paper`, `cream`, `parchment`, `sand`, `tag`), a deep
muted green brand scale (`brand-*`), a single terracotta accent (`clay-*`), and a
Fraunces serif (`font-display`) reserved for display headlines with Outfit for UI/body.

Reusable primitives:

- `SectionLabel` — numbered editorial labels (`01 / HOW IT WORKS`).
- `GarmentIcon` — line-silhouette garment set keyed by `ClothingType` (+ box/hanger).
- `GarmentTag` — punched-hole donation tag with mono metadata rows.
- `WovenMark` / `WeaveRule` — the sashiko-weave signature mark and thread dividers.
- `src/lib/impact.ts` — marketing impact figures; replace with a backend call later.

## Motion layer (React Bits)

`src/components/bits/` holds dependency-free ports of four React Bits components — `BlurText`,
`Reveal`, `CountUp` and `Magnet` — plus an AnimatedList-style `.rb-item` entrance class
(`listEntranceStyle` in `src/lib/style.ts`). They reimplement the originals with CSS transitions,
IntersectionObserver and `requestAnimationFrame`, so **no motion library (motion/GSAP) is installed**.
Used on the marketing hero, section reveals, dashboard stat counters and list entrances; all
entrance states resolve to fully visible under `prefers-reduced-motion`.

## Deploy

`netlify.toml` and `public/_redirects` are set up for SPA routing — publish directory `dist`,
build command `npm run build`.

## Using the real backend

The UI only ever talks to `RewovenApi` (`src/services/api.ts`). Two implementations exist:
`mockApi.ts` (browser storage, the default) and `httpApi.ts` (the Express backend under `/api/v1`).
`src/services/index.ts` picks one **once, from `VITE_API_MODE`**; the two are never mixed, and a failed
real request is shown as an error, never answered with mock data. See `.env.example`.

### Local development

```bash
# terminal 1: backend (needs PostgreSQL; see ../BACKEND/README.md). Seed the demo account once with
#   cd ../BACKEND && npm run db:seed
cd ../BACKEND && npm run dev                         # http://localhost:4000

# terminal 2: frontend in real-backend mode
VITE_API_MODE=http npm run dev                       # http://localhost:5173
```

Vite forwards `/api` to the backend (`VITE_DEV_API_TARGET`, default `http://localhost:4000`), so the browser
sees a single origin. The backend's default `CORS_ORIGIN=http://localhost:5173` already matches. In
real-backend mode the demo login is available at `meera.iyer@rewoven.demo` / `demo1234` (development only).

### Netlify (static frontend) + separately hosted backend

Netlify serves only the static build. Run the Express backend elsewhere and have Netlify **forward**
`/api/*` to it, so the browser still talks to one origin. Add this to `netlify.toml` *above* the SPA fallback
(a commented example is already there), with your backend's address:

```toml
[[redirects]]
  from = "/api/*"
  to = "https://YOUR-BACKEND-HOST/api/:splat"
  status = 200
  force = true
```

Site environment variables: `VITE_API_MODE=http`, and leave `VITE_API_BASE_URL` empty. Backend (production)
settings that depend on this: `NODE_ENV=production`, `CORS_ORIGIN=https://<your-netlify-site>`,
`TRUST_PROXY=1`, `PASSWORD_RESET_URL=https://<your-netlify-site>/reset-password`, and the database, session secret and photo
storage settings from `../BACKEND/.env.example`. The session cookie is `__Host-`prefixed and `Secure`, which only
works when the browser talks to the host that sets it: that is why the rewrite (same origin) is the supported setup.

**Calling the backend on another origin directly** (`VITE_API_BASE_URL=https://api...`) works for API calls and
cookies *within the same site*, but private photos will not render: the backend sends
`Cross-Origin-Resource-Policy: same-origin` on purpose. Do not loosen that without a security decision.

### Known gaps

- There is no **reset-password page** yet. The backend endpoints exist (`POST /api/v1/auth/password/forgot` and
  `/reset`), and its reset link points at `/reset-password?token=...`, but the frontend has no such route (it
  would show the 404 page). Also, no email provider is configured, so outside local development reset links are
  not delivered.
- Marketing copy elsewhere still calls the site a "student prototype" (footer, About, How it works). Statements
  about *where data is stored* are accurate in both modes.
