# Rewoven — Frontend

Donor-facing front end for **Rewoven**, a clothing donation and redistribution platform (CSET400C).
React + TypeScript + Vite + Tailwind CSS v4. All data runs against a mock API in the browser, so the
app is fully explorable without a backend.

## Commands

```bash
npm install
npm run dev        # local dev server
npm run build      # typecheck (tsc -b) + production build to dist/
npm run preview    # serve the production build
npm run lint       # oxlint
npm run typecheck  # tsc -b
npm run smoke      # build, then run the end-to-end smoke test in headless Chromium
```

`npm run smoke` needs Playwright's Chromium build cached at
`~/Library/Caches/ms-playwright/chromium_headless_shell-*` (already present on this machine).

## Demo account

```
meera.iyer@rewoven.demo / demo1234
```

Seeded with four donations (`DON-1001` … `DON-1004`) covering every status. The login screen has a
"Use demo credentials" helper. New sign-ups start at `DON-1005`.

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
