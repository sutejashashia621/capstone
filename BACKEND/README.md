# ClothRelay backend

Node.js · TypeScript · Express · PostgreSQL · Prisma. Milestones 1-4: scaffold and schema, authentication/sessions/profile, donations with enforced status transitions, private photo uploads, contact submissions, password recovery.

## Local setup

1. `cp .env.example .env` and fill in `DATABASE_URL`, `TEST_DATABASE_URL`, `SESSION_SECRET`.
2. Databases: `rewoven_dev` (development) and `rewoven_test` (tests) on local PostgreSQL. Test runs refuse any database whose name does not end in `_test`.
3. `npm install` (also generates the Prisma client), then:

| Command | Purpose |
|---|---|
| `npm run dev` | API with reload on `http://localhost:4000` |
| `npm run db:migrate` | create/apply a migration to the dev database |
| `npm run db:deploy` / `db:deploy:test` | apply existing migrations to dev / test |
| `npm run db:seed` | development only: demo donor + 4 sample donations + demo admin and pickup-staff accounts (idempotent; refuses production and non-`*_dev` databases) |
| `npm run photos:cleanup` | removes abandoned photo uploads (production: `node dist/jobs/cleanupPhotos.js`) |
| `npm run typecheck` · `lint` · `test` · `build` | checks |

Health check: `GET /api/v1/health`.

## Donations API (all routes need a session)

| Route | Who | Notes |
|---|---|---|
| `POST /api/v1/donations` | donors only, with a verified email (403 `forbidden` for staff, administrators, the owner and recipient organisations; 403 `email_not_verified` for an unverified donor) | Body `{items[], pickup{address,instructions,preferredDate,timeSlot}, notes}`. Owner comes from the session; pickup address is copied (snapshot). Pickup date is validated in IST. |
| `GET /api/v1/donations` | owner | Own donations, newest first (`?limit=`). |
| `GET /api/v1/donations/:publicId` | owner, pickup staff, admin | Anyone else gets the same 404 as a missing donation. |
| `POST /api/v1/donations/:publicId/status` | pickup staff, admin | Body `{status, note?}`. One step forward only; Verified and Pickup Assigned are admin-only. Donors always get 403. |

Public ids are global (`DON-1001`, `DON-1002`, ...) and separate from the internal UUID.

## Photos API (all routes need a session)

Contract used by the frontend integration later (the `RewovenApi` interface is unchanged: `Donation.images` stays `string[]`, now holding photo URLs):

1. **Upload before submitting.** Donors only (verified email required; other roles get 403 `forbidden`). `POST /api/v1/photos`, `multipart/form-data`, repeat the field **`photos`** (max 6 files per request, 10 MB each; JPEG, PNG or WebP). Returns `201 { photos: [{ id, url, bytes, createdAt }] }`. All-or-nothing: one bad file rejects the whole request (`400`, `fieldErrors: { "photos.<index>": ... }`).
2. **Attach on submit.** `POST /api/v1/donations` accepts `photoIds: string[]` (max 6, no duplicates, in display order). Each must be the caller's own and not yet attached, otherwise `400` with `fieldErrors.photoIds` (the same answer for foreign, missing and already-used photos). The donation response then lists them in `images` as `/api/v1/photos/<id>`.
3. **View.** `GET /api/v1/photos/:id` streams the image (always `image/jpeg`, `Cache-Control: private, no-store`). Allowed for the owner, and for pickup staff / admins once the photo belongs to a donation. Anyone else gets `404`.
4. **Discard.** `DELETE /api/v1/photos/:id`: owner only, only while unattached (`409` afterwards).

Every upload is validated by its actual bytes (file name and declared type are ignored), decoded, rotated upright, and **re-encoded as JPEG**, which removes EXIF (including GPS), XMP and other metadata. Limits: at most 12 unattached photos per user, 40 upload requests per hour per user, images over 40 megapixels refused.

### Storage and cleanup

- Bytes live behind the `PhotoStorage` interface (`src/modules/photos/storage.ts`); PostgreSQL stores only an opaque key (`<uuid>.jpg`), type and size. `STORAGE_DRIVER=local` keeps files in `UPLOAD_DIR` (git-ignored, mode 0700/0600, never served directly, refused inside `src/`, `dist/`, `public/`). A production provider is added by implementing the interface and one line in `storageFactory.ts`.
- **Uploads that are never attached** are removed after 24 hours, and a user's own stale uploads are cleared whenever they upload again.
- **Remaining operational requirement:** run `photos:cleanup` on a schedule (e.g. hourly). It also removes orphan files left by a crash or a failed delete (files with no database row, older than 1 hour). Without the job, such orphans accumulate (never exposed, only disk usage).
- Deleting a *user* removes their photo rows; their files are then removed by the same job.

## Contact API (public)

`POST /api/v1/contact` with `{ name, email, subject, message }` returns `201 { reference }` (e.g. `MSG-482913`). Strict body; text is cleaned (control and bidirectional characters removed, whitespace tidied) before the limits are applied: name 2-100, subject 3-150, message 15-5000 characters. Limits: 5 per IP per hour, 300 per hour across everyone. An identical message from the same address within 10 minutes returns the original reference instead of storing a second copy. Stored text is untrusted: escape it wherever it is displayed. No email is sent.

## Password recovery API (public)

| Route | Behavior |
|---|---|
| `POST /api/v1/auth/password/forgot` `{ email }` | Always `202 { accepted: true }` for a well-formed address, whether or not an account exists (same body and headers). For an existing account it retires earlier links, stores the hash of a new single-use token (valid 60 minutes, `PASSWORD_RESET_TTL_MINUTES`) and hands the link to the mailer. 10 per IP and 5 per address per hour. |
| `POST /api/v1/auth/password/reset` `{ token, newPassword }` | `204` on success: password replaced, **every session of that one account ended**, other links for it retired. Does not sign the user in. Unknown, expired and used tokens all give the same `400 invalid_token`. The password policy is checked first, so a rejected password does not use up the link. 10 attempts per IP per 15 minutes. |

Delivery (`MAIL_DRIVER`): `console` (development only) prints the link to the server console; `none` (default everywhere else) sends nothing and logs no token, link or address. The link is `PASSWORD_RESET_URL?token=...` (default `<first CORS origin>/reset-password`) and is never returned by the API. **Until an email provider is implemented (`src/modules/recovery/mailer.ts`), password recovery cannot deliver links outside development.**

## Email verification and delivery (Resend)

- New accounts start **unverified** (`User.emailVerifiedAt` is null). They can sign in, but `POST /donations` and `POST /photos` answer `403 email_not_verified` until the address is verified. Accounts that existed when the `email_verification` migration ran were marked verified.
- `POST /api/v1/auth/email/verify` `{ token }` (public, 10 per IP per 15 min): `204` on success; unknown, expired, used, superseded and wrong-address tokens all give the same `400 invalid_token`. Links last 24 hours, work once, and only the newest link for an account works.
- `POST /api/v1/auth/email/resend` (signed in, 5 per user per hour): sends a link to the session user's current address. `503 email_failed` if the provider did not accept the message; it is never reported as sent.
- Changing the email on the profile clears verification and sends a link to the new address. Signing up sends the first link.
- Delivery (`MAIL_DRIVER`): `console` (development only) prints links; `resend` sends through Resend (needs `RESEND_API_KEY` and `MAIL_FROM`); `none` (default elsewhere) sends nothing, and verification requests then fail honestly. The same mailer sends password-reset links.
- **Resend setup you must do yourself:** create a Resend account and API key. Without a verified domain Resend only delivers from `onboarding@resend.dev` to the account owner's own address, which is enough to try the flow but not for real users. To email everyone, add and verify a domain in Resend (the DNS records it shows you) and set `MAIL_FROM` to an address on that domain. Set `PASSWORD_RESET_URL` and `EMAIL_VERIFICATION_URL` to your deployed site's pages.

## Frontend integration

The frontend's real-backend mode is described in `../FRONTEND/README.md`. For local development the defaults already line up (`CORS_ORIGIN=http://localhost:5173`, backend on port 4000). `scripts/e2e-prepare.ts` clears and seeds **`rewoven_test` only** for `../FRONTEND/e2e-http.mjs`; it refuses to run against anything else.

## Operations (staff) API

Pickup staff and admins only. Donors and recipient organisations get `403`, signed-out callers `401`; this is enforced on the server for every request.

| Route | Behavior |
|---|---|
| `GET /api/v1/staff/donations?status=<stage>&limit=<1-100>` | Every donor's donations, **oldest first** (donation number breaks ties). `status` is optional (e.g. `Submitted`, `Pickup Assigned`); `limit` defaults to 50 and is capped at 100. Unknown parameters are rejected. Returns `{ donations, total, counts }`, where `total` is the number matching the filter and `counts` has a total for every stage regardless of the filter. |
| `GET /api/v1/donations/:id` | Unchanged for donors. For staff/admins the response also carries `donor: { fullName, phone }` and `nextAction: { status, permitted }` (`null` when delivered). Neither field is ever sent to a donor, not even on their own donation. The donor's e-mail is never included. |
| `POST /api/v1/donations/:id/status` | Unchanged role split (admins: Verified, Pickup Assigned; pickup staff and admins: Picked Up, Delivered). **Delivered now requires `recipientOrganisation`** (2-120 characters, tidied); it is recorded in the event's note as `Delivered to <name>` (an optional `note` is appended). `recipientOrganisation` is rejected for every other stage. No schema change. |

### Local demo accounts (development only)

`npm run db:seed` (against `rewoven_dev`) creates, if missing, in addition to the donor `meera.iyer@rewoven.demo` / `demo1234`:

| Role | E-mail | Password |
|---|---|---|
| Administrator | `admin@rewoven.demo` | `admin1234` |
| Pickup staff | `staff@rewoven.demo` | `staff1234` |

These exist only because the seed refuses to run in production, and signup always creates donors. The seed never modifies an existing account: if one of those e-mails is already registered by someone else, it is left untouched and reported.
