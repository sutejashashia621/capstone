/**
 * End-to-end check of the frontend running in REAL-BACKEND mode (VITE_API_MODE=http).
 *
 * What it starts (all local, all on throw-away ports):
 *   - the Express backend from ../BACKEND, against the clothrelay_test database (never clothrelay_dev),
 *     with photo storage in a temporary directory;
 *   - a production build of this frontend with VITE_API_MODE=http, served by `vite preview`,
 *     which forwards /api to the backend exactly as a Netlify rewrite would;
 *   - headless Chromium, which uses the app like a person would.
 *
 * Every check has a way to fail if the app were secretly using the mock instead of the backend:
 * it looks at the database, the files on disk, the server's own messages and browser storage.
 *
 * Run: npm run e2e:http     (needs PostgreSQL running with clothrelay_test, see BACKEND/README.md)
 */
import { chromium, request as playwrightRequest } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FRONTEND = dirname(fileURLToPath(import.meta.url))
const BACKEND = resolve(FRONTEND, '../BACKEND')
const API_PORT = 4021
const WEB_PORT = 4174
const WEB = `http://localhost:${WEB_PORT}`
const API = `http://localhost:${API_PORT}`
const PSQL = process.env.PSQL ?? '/Applications/Postgres.app/Contents/Versions/18/bin/psql'
const CHROMIUM = join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell')

// Variants (environment variables):
//   E2E_DIRECT_API=1          the browser calls the backend origin directly (CORS + cross-origin cookies,
//                             absolute photo URLs) instead of going through the same-origin proxy;
//   E2E_FRONTEND_MODE=mock    NEGATIVE CONTROL: builds the frontend in mock mode. Most checks must FAIL,
//                             which proves they really detect whether the backend is in use.
const FRONTEND_MODE = process.env.E2E_FRONTEND_MODE ?? 'http'
const DIRECT = process.env.E2E_DIRECT_API === '1'
const results = []
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Reads KEY=value pairs from the backend's .env (the test database URL lives there). */
function readBackendEnv() {
  const file = join(BACKEND, '.env')
  if (!existsSync(file)) throw new Error('BACKEND/.env not found. See BACKEND/README.md.')
  return Object.fromEntries(
    readFileSync(file, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  )
}

const backendEnv = readBackendEnv()
const TEST_DB_URL = backendEnv.TEST_DATABASE_URL
if (!TEST_DB_URL?.endsWith('/clothrelay_test')) throw new Error('TEST_DATABASE_URL must point at clothrelay_test.')
const dbUrl = new URL(TEST_DB_URL)
// Connection details go in environment variables, not on the command line where `ps` could show them.
const psqlEnv = {
  ...process.env,
  PGHOST: dbUrl.hostname,
  PGPORT: dbUrl.port || '5432',
  PGUSER: decodeURIComponent(dbUrl.username),
  PGPASSWORD: decodeURIComponent(dbUrl.password),
  PGDATABASE: dbUrl.pathname.slice(1),
}
const psql = (sql) => execFileSync(PSQL, ['-Atc', sql], { encoding: 'utf8', env: psqlEnv }).trim()

const uploadDir = mkdtempSync(join(tmpdir(), 'clothrelay-e2e-photos-'))
const children = []
const serverLog = []

function start(command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', (d) => serverLog.push(String(d)))
  child.stderr.on('data', (d) => serverLog.push(String(d)))
  children.push(child)
  return child
}

async function waitFor(url, label, tries = 120) {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetch(url)).status < 500) return
    } catch {}
    await sleep(250)
  }
  throw new Error(`${label} did not start (${url})`)
}

const page_errors = []

try {
  // ---- 1. database, backend, frontend --------------------------------------------------------
  console.log('Preparing clothrelay_test (cleared and seeded with the demo account)...')
  execFileSync('npx', ['tsx', 'scripts/e2e-prepare.ts'], {
    cwd: BACKEND,
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: TEST_DB_URL },
    stdio: 'inherit',
  })

  console.log('Starting the backend...')
  start('npx', ['tsx', 'src/server.ts'], {
    cwd: BACKEND,
    // MAIL_DRIVER=none: the end-to-end run must never send real email through a provider configured in BACKEND/.env.
    env: { ...process.env, NODE_ENV: 'test', MAIL_DRIVER: 'none', DATABASE_URL: TEST_DB_URL, PORT: String(API_PORT), UPLOAD_DIR: uploadDir, CORS_ORIGIN: WEB },
  })
  await waitFor(`${API}/api/v1/health`, 'backend')

  console.log('Building the frontend in real-backend mode...')
  const cache = 'node_modules/.cache/e2e-http'
  execFileSync('npx', ['vite', 'build', '--outDir', cache, '--emptyOutDir'], {
    cwd: FRONTEND,
    env: { ...process.env, VITE_API_MODE: FRONTEND_MODE, VITE_API_BASE_URL: DIRECT ? API : '' },
    stdio: 'ignore',
  })
  start('npx', ['vite', 'preview', '--outDir', cache, '--port', String(WEB_PORT), '--strictPort'], {
    cwd: FRONTEND,
    env: { ...process.env, VITE_DEV_API_TARGET: API },
  })
  await waitFor(`${WEB}/`, 'frontend preview')

  // A real JPEG for the upload test.
  const sharp = createRequire(join(BACKEND, 'package.json'))('sharp')
  const photoPath = join(uploadDir, '..', `e2e-photo-${process.pid}.jpg`)
  await sharp({ create: { width: 900, height: 600, channels: 3, background: '#5a8a6a' } }).jpeg().toFile(photoPath)

  // ---- 2. the browser ------------------------------------------------------------------------
  const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  const page = await context.newPage()
  const apiRequests = []
  const failedRequests = []
  page.on('pageerror', (e) => page_errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    // Failed API calls we provoke on purpose show up as "Failed to load resource": not app errors.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page_errors.push(`console: ${m.text()}`)
  })
  page.on('requestfailed', (r) => failedRequests.push(`${new URL(r.url()).pathname} -> ${r.failure()?.errorText}`))
  page.on('request', (r) => {
    if (r.url().includes('/api/')) apiRequests.push(`${r.method()} ${new URL(r.url()).pathname}`)
  })

  const main = async () => (await page.locator('main').innerText()).toLowerCase()
  const waitMain = (text, timeout = 8000) =>
    page.waitForFunction((t) => (document.querySelector('main')?.innerText.toLowerCase() ?? '').includes(t), text, { timeout }).catch(() => {})
  // The login/signup/forgot-password screens use a layout without <main>, so read the whole body there.
  const body = async () => (await page.locator('body').innerText()).toLowerCase()
  const waitBody = (text, timeout = 8000) =>
    page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), text, { timeout }).catch(() => {})
  const storageKeys = () => page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)))
  const login = async (email, password) => {
    await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' })
    await page.fill('#login-email', email)
    await page.fill('input[type=password]', password)
    await page.click('button[type=submit]')
  }

  // ---- 3. signed out -------------------------------------------------------------------------
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  check('signed-out /app redirects to login', page.url().endsWith('/login'))
  check('the app asked the real backend who is signed in', apiRequests.includes('GET /api/v1/auth/me'))
  check('login page does not advertise a demo account in a real-backend production build', (await page.locator('text=Demo account').count()) === 0)

  // ---- 4. login failures show the SERVER's wording (the mock words them differently) ----------
  await login('meera.iyer@clothrelay.test', 'wrong-password-1')
  await waitBody('incorrect email or password')
  check('wrong password shows the backend’s generic message', (await body()).includes('incorrect email or password'))
  check('still on the login page after a failed login', page.url().endsWith('/login'))
  await login('nobody@clothrelay.test', 'wrong-password-1')
  await waitBody('incorrect email or password')
  check('unknown email gets the very same message (no account enumeration)', (await body()).includes('incorrect email or password'))

  // ---- 5. login, session cookie, restore ------------------------------------------------------
  await login('meera.iyer@clothrelay.test', 'demo1234')
  await page.waitForURL('**/app', { timeout: 10000 })
  await waitMain('don-1004')
  const dash = await main()
  check('dashboard shows the four seeded donations from the database', ['don-1001', 'don-1002', 'don-1003', 'don-1004'].every((id) => dash.includes(id)))
  const cookies = await context.cookies(WEB)
  const sid = cookies.find((c) => c.name === 'cr_sid')
  check('session is an HttpOnly cookie set by the server', sid?.httpOnly === true)
  check('the cookie is not readable from page scripts', !(await page.evaluate(() => document.cookie)).includes('cr_sid'))
  check('nothing was written to browser storage (the mock would have written its database there)', (await storageKeys()).length === 0, JSON.stringify(await storageKeys()))
  check('the server created a session row', psql(`select count(*) from "Session"`) === '1')
  await page.reload({ waitUntil: 'networkidle' })
  await waitMain('don-1004')
  check('session is restored on reload', page.url().endsWith('/app') && (await main()).includes('don-1004'))

  // ---- 6. donations: list, filter, details ----------------------------------------------------
  await page.goto(`${WEB}/app/donations`, { waitUntil: 'networkidle' })
  await waitMain('don-1004')
  check('my donations lists all four', (await main()).includes('don-1001') && (await main()).includes('don-1004'))
  await page.click('button:has-text("Active")')
  await page.waitForTimeout(300)
  const active = await main()
  check('Active filter hides the delivered donation', active.includes('don-1004') && !active.includes('don-1001'))

  await page.goto(`${WEB}/app/donations/DON-1004`, { waitUntil: 'networkidle' })
  await waitMain('status timeline')
  check('details shows the server timeline', (await main()).includes('status timeline'))
  check('a donor is not offered the staff-only status control', (await page.locator('button:has-text("advance to next stage")').count()) === 0)
  const forged = await page.request.post(`${DIRECT ? API : WEB}/api/v1/donations/DON-1004/status`, { data: { status: 'Verified' }, headers: { Origin: WEB } })
  check('the server itself refuses a donor’s status change (403)', forged.status() === 403, `status ${forged.status()}`)
  check('...and the status really did not change', psql(`select status from "Donation" where "publicNumber"=1004`) === 'SUBMITTED')

  // ---- 7. donate: with a photo, and without ---------------------------------------------------
  const pickupDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  async function donate({ photo }) {
    await page.goto(`${WEB}/app/donate`, { waitUntil: 'networkidle' })
    await waitMain('clothing type')
    await page.click('button:has-text("Continue")')
    await page.waitForTimeout(350)
    if (photo) {
      check('photo step no longer claims photos stay in the browser', !(await main()).includes('stays in this browser') && !(await main()).includes('nothing is uploaded'))
      await page.setInputFiles('input[type=file]', photo)
      await page.waitForSelector('img[alt^="Photo 1 of the clothes"]', { timeout: 8000 })
    }
    await page.click('button:has-text("Continue")')
    await page.waitForTimeout(350)
    await page.fill('#pickup-date', pickupDate)
    await page.click('button:has-text("Continue")')
    await page.waitForTimeout(450)
    await page.click('button:has-text("Submit Donation")')
    await page.waitForURL('**/app/donate/confirmation/**', { timeout: 15000 })
    return page.url().split('/').pop()
  }

  const withPhoto = await donate({ photo: photoPath })
  check('server-generated donation id is shown (DON-1005)', withPhoto === 'DON-1005', withPhoto)
  check('the donation exists in PostgreSQL', psql(`select count(*) from "Donation" where "publicNumber"=1005`) === '1')
  check('its photo was uploaded and attached', psql(`select count(*) from "DonationPhoto" p join "Donation" d on d.id=p."donationId" where d."publicNumber"=1005`) === '1')
  const stored = readdirSync(uploadDir).filter((f) => f.endsWith('.jpg'))
  check('the photo bytes are in the private storage directory, as a JPEG', stored.length === 1 && readFileSync(join(uploadDir, stored[0])).subarray(0, 3).toString('hex') === 'ffd8ff')
  check('the storage directory is owner-only (700) and the file 600', (statSync(uploadDir).mode & 0o777) === 0o700 && (statSync(join(uploadDir, stored[0])).mode & 0o777) === 0o600)

  await page.goto(`${WEB}/app/donations/DON-1005`, { waitUntil: 'networkidle' })
  await waitMain('status timeline')
  const img = page.locator('img[alt^="Photo 1 attached to donation DON-1005"]')
  await img.waitFor({ timeout: 8000 })
  const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0)
  const src = await img.getAttribute('src')
  check('the attached photo displays on the details page, via the authenticated API', loaded && (DIRECT ? src.startsWith(`${API}/api/v1/photos/`) : src.startsWith('/api/v1/photos/')), `${src} | browser reported: ${failedRequests.filter((f) => f.includes('/photos/')).join('; ') || 'nothing'}`)
  const anonymous = await playwrightRequest.newContext()
  const anonResponse = await anonymous.get(src.startsWith('http') ? src : `${WEB}${src}`)
  check('the same photo URL is refused without a session (401)', anonResponse.status() === 401, `status ${anonResponse.status()}`)
  await anonymous.dispose()
  const direct = await fetch(`${API}/uploads/${stored[0]}`)
  check('stored files are not served from any public path', direct.status === 404)

  const noPhoto = await donate({ photo: null })
  check('a donation without photos still works (photos stay optional)', noPhoto === 'DON-1006', noPhoto)
  check('...and has no photo rows', psql(`select count(*) from "DonationPhoto" p join "Donation" d on d.id=p."donationId" where d."publicNumber"=1006`) === '0')

  // ---- 8. profile -----------------------------------------------------------------------------
  await page.goto(`${WEB}/app/profile`, { waitUntil: 'networkidle' })
  await waitMain('change password')
  check('profile is prefilled from the server', (await page.inputValue('#profile-city')) === 'Bengaluru')
  await page.fill('#profile-phone', '+91 90000 00000')
  await page.fill('#profile-city', 'Mysuru')
  await page.click('button:has-text("Save changes")')
  await waitMain('profile saved')
  check('profile saves', (await main()).includes('profile saved'))
  check('...and is stored in PostgreSQL', psql(`select phone||'|'||"addressCity" from "User"`) === '+91 90000 00000|Mysuru')
  check('...with honest wording (not "in this browser")', !(await main()).includes('in this browser'))
  await page.reload({ waitUntil: 'networkidle' })
  await waitMain('change password')
  check('the change survives a reload (read back from the server)', (await page.inputValue('#profile-city')) === 'Mysuru')

  // ---- 9. contact and password recovery -------------------------------------------------------
  await page.goto(`${WEB}/contact`, { waitUntil: 'networkidle' })
  await page.fill('#contact-name', 'E2E Visitor')
  await page.fill('#contact-email', 'visitor@example.com')
  await page.fill('#contact-subject', 'End to end check')
  await page.fill('#contact-message', 'This message was sent by the automated end-to-end check.')
  await page.click('button[type=submit]')
  await waitMain('message received')
  const reference = (await page.locator('main').innerText()).match(/MSG-\d+/)?.[0]
  check('contact returns a server reference (six digits; the mock makes four)', /^MSG-\d{6}$/.test(reference ?? ''), reference)
  check('the message is stored in PostgreSQL', psql(`select count(*) from "ContactMessage" where reference='${reference}' and email='visitor@example.com'`) === '1')

  await page.goto(`${WEB}/forgot-password`, { waitUntil: 'networkidle' })
  await page.fill('#reset-email', 'meera.iyer@clothrelay.test')
  await page.click('button[type=submit]')
  await waitBody('request received')
  check('password recovery request is accepted', (await body()).includes('request received'))
  check('...and the page does not claim an email was sent when none can be', (await body()).includes('email is not set up on this server') && !(await body()).includes('check your inbox'))
  check('the backend created a single-use reset token (stored hashed)', psql(`select count(*) from "PasswordResetToken" t join "User" u on u.id=t."userId" where u.email='meera.iyer@clothrelay.test' and length(t."tokenHash")=64`) === '1')

  // ---- 9b. THE OPERATIONAL LIFECYCLE: donor -> pickup staff (refused) -> admin -> pickup staff -> donor ----
  const logout = async () => {
    await page.click('button:has-text("Logout")')
    await page.waitForURL((u) => !u.pathname.startsWith('/app'), { timeout: 8000 })
  }
  const openDetails = async (id) => {
    await page.goto(`${WEB}/app/donations/${id}`, { waitUntil: 'networkidle' })
    await waitMain('status timeline')
  }
  const opsLink = 'nav[aria-label="Dashboard"] a:has-text("Operations")'
  const navLabels = async () => (await page.locator('nav[aria-label="Dashboard"] a').allInnerTexts()).map((t) => t.trim())
  const pad = (n) => String(n).padStart(2, '0')
  const dbCount = (status) => Number(psql(`select count(*) from "Donation" where status='${status}'`))
  /** Reads a dashboard stat card by its label, waiting for the count-up animation to settle on the expected value. */
  async function statValue(label, expected) {
    for (let i = 0; i < 30; i++) {
      const value = await page.evaluate((l) => {
        const el = [...document.querySelectorAll('main p')].find((p) => p.textContent.trim().toLowerCase() === l)
        return el?.parentElement?.querySelector('p.font-display')?.textContent?.trim() ?? null
      }, label.toLowerCase())
      if (value === expected) return value
      await sleep(150)
    }
    return await page.evaluate((l) => [...document.querySelectorAll('main p')].find((p) => p.textContent.trim().toLowerCase() === l)?.parentElement?.querySelector('p.font-display')?.textContent?.trim() ?? null, label.toLowerCase())
  }
  const roleChain = (n) =>
    psql(`select string_agg(e.status::text||':'||coalesce(u.role::text,'-'), ',' order by e.at) from "StatusEvent" e join "Donation" d on d.id=e."donationId" left join "User" u on u.id=e."actorId" where d."publicNumber"=${n}`)
  const apiBase = DIRECT ? API : WEB

  // Direct-URL access to donor-only screens, and what an operator must (not) see (real backend).
  const checkOperatorAccess = async (who, workspace, dashboardText) => {
    check(`${who}: sidebar says "${workspace}"`, (await body()).includes(workspace.toLowerCase()))
    for (const path of ['/app/donate', '/app/donations', '/app/donate/confirmation/DON-1001']) {
      await page.goto(`${WEB}${path}`, { waitUntil: 'networkidle' })
      await waitMain(dashboardText)
      check(`${who}: ${path} redirects to their own dashboard`, page.url().endsWith('/app') && (await main()).includes(dashboardText), page.url())
    }
    await page.goto(`${WEB}/app/donations/DON-1001`, { waitUntil: 'networkidle' })
    await waitMain('status timeline')
    const delivered = await main()
    check(`${who}: a delivered donation offers no "Start another one"`, delivered.includes('completed its journey') && !delivered.includes('start another one'))
    check(`${who}: the donation page links back to Operations, not to donor lists`, (await page.locator('main a[href="/app/donations"]').count()) === 0 && (await page.locator('main a[href="/app/operations"]').count()) > 0)
    await page.goto(`${WEB}/`, { waitUntil: 'networkidle' })
    const home = (await page.locator('main').innerText()).toLowerCase()
    check(`${who}: the home page offers no "Donate Clothes" button`, !home.includes('donate clothes') && home.includes('go to dashboard'))
    check(`${who}: no link to /app/donate anywhere on the home page`, (await page.locator('a[href="/app/donate"]').count()) === 0)
    await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
    await waitMain(dashboardText)
  }

  // 1. A donor submits a donation (with a photo, so staff can inspect it later).
  const lifeId = await donate({ photo: photoPath })
  check('LIFECYCLE 1: the donor submits a donation (server-numbered DON-1007)', lifeId === 'DON-1007', lifeId)

  // 2. What a donor can NOT do, even by building requests by hand.
  const donorList = await page.request.get(`${apiBase}/api/v1/staff/donations`, { headers: { Origin: WEB } })
  check('a donor cannot call the operations list (403)', donorList.status() === 403, `status ${donorList.status()}`)
  const donorOwn = await (await page.request.get(`${apiBase}/api/v1/donations/${lifeId}`, { headers: { Origin: WEB } })).json()
  check('a donor’s own donation carries no donor-contact and no next-action fields', !('donor' in donorOwn.donation) && !('nextAction' in donorOwn.donation))
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  check('a donor has no Operations menu item', (await page.locator(opsLink).count()) === 0)
  await page.goto(`${WEB}/app/operations`, { waitUntil: 'networkidle' })
  check('...and the Operations page sends a donor back to the dashboard', page.url().endsWith('/app'))
  await logout()
  const nobody = await playwrightRequest.newContext()
  check('a signed-out caller is refused by the operations list (401)', (await nobody.get(`${apiBase}/api/v1/staff/donations`)).status() === 401)
  await nobody.dispose()

  // 3. Pickup staff can see the queue and the donor's contact, but may not verify.
  await login('staff@clothrelay.test', 'staff1234')
  await page.waitForURL('**/app', { timeout: 10000 })
  await page.waitForSelector(opsLink, { timeout: 8000 })
  check('pickup staff see the Operations menu item', (await page.locator(opsLink).count()) === 1)
  await waitMain('pickups & deliveries')
  check('pickup staff navigation is Dashboard, Operations, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Operations', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))
  check('DASHBOARD staff: "To collect" equals the database’s Pickup Assigned count', (await statValue('To collect', pad(dbCount('PICKUP_ASSIGNED')))) === pad(dbCount('PICKUP_ASSIGNED')))
  check('DASHBOARD staff: "To deliver" equals the database’s Picked Up count', (await statValue('To deliver', pad(dbCount('PICKED_UP')))) === pad(dbCount('PICKED_UP')))
  await checkOperatorAccess('pickup staff', 'Pickup staff workspace', 'pickups & deliveries')
  check('DASHBOARD staff: the donations to handle show the donor’s contact', (await main()).includes('meera iyer') || dbCount('PICKUP_ASSIGNED') + dbCount('PICKED_UP') === 0)
  await page.click(opsLink)
  await waitMain(lifeId.toLowerCase())
  check('the operations queue shows donations from every donor, with the donor’s name', (await main()).includes(lifeId.toLowerCase()) && (await main()).includes('meera iyer'))
  await page.click('button:has-text("Submitted")')
  await page.waitForTimeout(500)
  const submittedQueue = await main()
  check('filtering by stage is applied by the server (Submitted shows DON-1007 but not the delivered DON-1001)', submittedQueue.includes('don-1007') && !submittedQueue.includes('don-1001'))
  await page.click(`main a[href="/app/donations/${lifeId}"]`)
  await waitMain('status timeline')
  const donorPhone = psql(`select phone from "User" where email='meera.iyer@clothrelay.test'`)
  check('staff see the donor’s name and phone on the donation', (await main()).includes('meera iyer') && (await page.locator('main').innerText()).includes(donorPhone), donorPhone)
  const staffImg = page.locator(`img[alt^="Photo 1 attached to donation ${lifeId}"]`)
  await staffImg.waitFor({ timeout: 8000 })
  check('staff can see the donation’s photograph', await staffImg.evaluate((el) => el.complete && el.naturalWidth > 0))
  check('staff are told they cannot perform the first step (admin work), and get no button', (await main()).includes('your role cannot perform this step') && (await page.locator('button:has-text("Advance to next stage")').count()) === 0)
  const staffVerify = await page.request.post(`${apiBase}/api/v1/donations/${lifeId}/status`, { data: { status: 'Verified' }, headers: { Origin: WEB } })
  check('...and the server itself refuses pickup staff the verification (403)', staffVerify.status() === 403, `status ${staffVerify.status()}`)
  check('...status unchanged', psql(`select status from "Donation" where "publicNumber"=1007`) === 'SUBMITTED')
  check('RETURN: pickup staff never see the "Return to previous stage" control', (await page.locator('button:has-text("Return to previous stage")').count()) === 0 && !(await main()).includes('correct a mistake'))
  const staffRevert = await page.request.post(`${apiBase}/api/v1/donations/${lifeId}/revert`, { data: { expectedStatus: 'Submitted' }, headers: { Origin: WEB } })
  check('RETURN: the server refuses pickup staff a hand-built reversal (403)', staffRevert.status() === 403, `status ${staffRevert.status()}`)
  await logout()

  // 4. The administrator verifies and assigns the pickup.
  await login('admin@clothrelay.test', 'admin1234')
  await page.waitForURL('**/app', { timeout: 10000 })
  await page.waitForSelector(opsLink, { timeout: 8000 })
  await waitMain('operations overview')
  check('admin navigation is Dashboard, Operations, Messages, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Operations', 'Messages', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))
  const totalDonations = Number(psql(`select count(*) from "Donation"`))
  check('DASHBOARD admin: "Total donations" equals the database’s donation count', (await statValue('Total donations', pad(totalDonations))) === pad(totalDonations))
  check('DASHBOARD admin: "To verify" equals the database’s Submitted count', (await statValue('To verify', pad(dbCount('SUBMITTED')))) === pad(dbCount('SUBMITTED')))
  check('DASHBOARD admin: "Delivered" equals the database’s Delivered count', (await statValue('Delivered', pad(dbCount('DELIVERED')))) === pad(dbCount('DELIVERED')))
  await checkOperatorAccess('admin', 'Admin workspace', 'operations overview')
  check('DASHBOARD admin: a clear link to Operations', (await page.locator('main a:has-text("Open Operations")').count()) > 0)
  await page.click(opsLink)
  await waitMain(lifeId.toLowerCase())
  await page.click('button:has-text("Submitted")')
  await page.waitForTimeout(500)
  check('LIFECYCLE 2: the administrator finds the new donation in the Submitted queue', (await main()).includes('don-1007'))
  await page.click(`main a[href="/app/donations/${lifeId}"]`)
  await waitMain('status timeline')
  await page.click('button:has-text("Advance to next stage")')
  await waitMain('item list and photos reviewed')
  check('LIFECYCLE 2: the administrator verifies it', psql(`select status from "Donation" where "publicNumber"=1007`) === 'VERIFIED' && (await main()).includes('item list and photos reviewed'))
  await page.click('button:has-text("Advance to next stage")')
  await waitMain('pickup slot reserved')
  check('LIFECYCLE 3: the administrator assigns the pickup', psql(`select status from "Donation" where "publicNumber"=1007`) === 'PICKUP_ASSIGNED')

  // ---- 4b. THE ADMIN CORRECTS A MISTAKE: "Return to previous stage" --------------------------------
  const dbStatus = () => psql(`select status from "Donation" where "publicNumber"=1007`)
  const eventsOf = () => psql(`select count(*) from "StatusEvent" e join "Donation" d on d.id=e."donationId" where d."publicNumber"=1007`)
  const dialog = page.locator('div[role="alertdialog"]')
  const returnButton = page.locator('button:has-text("Return to previous stage")')
  check('RETURN: an administrator sees the clearly separated "Correct a mistake" section', (await main()).includes('correct a mistake') && (await returnButton.count()) === 1)
  await returnButton.click()
  await dialog.waitFor({ timeout: 5000 })
  const dialogText = (await dialog.innerText()).toLowerCase()
  check('RETURN: the confirmation shows the current and the target stage', dialogText.includes('current stage') && dialogText.includes('pickup assigned') && dialogText.includes('return to') && dialogText.includes('verified'), dialogText.replace(/\s+/g, ' ').slice(0, 160))
  check('RETURN: focus starts on the safe choice (Cancel)', await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Cancel'))
  await page.click('div[role="alertdialog"] button:has-text("Cancel")')
  check('RETURN: Cancel closes the dialog and changes nothing', (await dialog.count()) === 0 && dbStatus() === 'PICKUP_ASSIGNED')
  await returnButton.click()
  await dialog.waitFor({ timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('RETURN: Escape also closes it without changing anything', (await dialog.count()) === 0 && dbStatus() === 'PICKUP_ASSIGNED')

  // A STALE page: another administrator advances the donation while this dialog is open.
  await returnButton.click()
  await dialog.waitFor({ timeout: 5000 })
  psql(`update "Donation" set status='PICKED_UP' where "publicNumber"=1007`) // simulates a concurrent change by someone else
  const eventsBeforeStale = eventsOf()
  await page.click('div[role="alertdialog"] button:has-text("Return to Verified")')
  await waitMain('refresh the page and review it')
  check('RETURN (stale): the server refuses and explains, instead of overwriting the newer status', (await main()).includes('refresh the page and review it') && dbStatus() === 'PICKED_UP' && eventsOf() === eventsBeforeStale)
  await page.waitForTimeout(600)
  check('RETURN (stale): the page then shows the donation’s real, current stage', (await main()).includes('collected and moved') || (await page.locator('button:has-text("Return to previous stage")').count()) === 1)
  psql(`update "Donation" set status='PICKUP_ASSIGNED' where "publicNumber"=1007`) // restore the scenario
  await openDetails(lifeId)

  // The real return, with a reason.
  const eventsBefore = Number(eventsOf())
  await returnButton.click()
  await dialog.waitFor({ timeout: 5000 })
  await page.fill('#reversal-reason', '  Assigned the   wrong slot ')
  await page.click('div[role="alertdialog"] button:has-text("Return to Verified")')
  await waitMain('returned to verified from pickup assigned')
  check('RETURN: the donation is back at Verified', dbStatus() === 'VERIFIED')
  check('RETURN: the timeline shows the correction, with the cleaned reason', (await main()).includes('corrections') && (await main()).includes('reason: assigned the wrong slot'))
  check('RETURN: history is appended, never rewritten (one more event, the original ones intact)', Number(eventsOf()) === eventsBefore + 1 && psql(`select count(*) from "StatusEvent" e join "Donation" d on d.id=e."donationId" where d."publicNumber"=1007 and e."revertedFrom" is null`) === '3')
  check('RETURN: the correction records who did it and from which stage', psql(`select u.email||'|'||e."revertedFrom" from "StatusEvent" e join "Donation" d on d.id=e."donationId" join "User" u on u.id=e."actorId" where d."publicNumber"=1007 and e."revertedFrom" is not null`) === 'admin@clothrelay.test|PICKUP_ASSIGNED')
  check('RETURN: the stage the donation was returned past shows as pending again (no stale date)', await page.evaluate(() => { const li = [...document.querySelectorAll('main ol li')].find((x) => x.textContent.includes('Pickup Assigned')); return !!li && li.textContent.includes('Pending') }))
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  await waitMain('operations overview')
  check('RETURN: the admin dashboard counts follow ("To assign pickup" = Verified count in the database)', (await statValue('To assign pickup', pad(dbCount('VERIFIED')))) === pad(dbCount('VERIFIED')) && dbCount('VERIFIED') >= 1)
  await openDetails(lifeId)
  await page.click('button:has-text("Advance to next stage")')
  await waitMain('pickup slot reserved')
  check('RETURN: the donation can move forward again, extending the same history', dbStatus() === 'PICKUP_ASSIGNED' && Number(eventsOf()) === eventsBefore + 2)
  await page.goto(`${WEB}/app/operations`, { waitUntil: 'networkidle' })
  await page.click('button:has-text("Pickup Assigned")')
  await page.waitForTimeout(500)
  check('the queue now lists it under Pickup Assigned', (await main()).includes('don-1007'))
  await logout()

  // 5. Pickup staff collect it and deliver it, naming the recipient organisation.
  await login('staff@clothrelay.test', 'staff1234')
  await page.waitForURL('**/app', { timeout: 10000 })
  await openDetails(lifeId)
  check('pickup staff are now offered the next step', (await page.locator('button:has-text("Advance to next stage")').count()) === 1)
  await page.click('button:has-text("Advance to next stage")')
  await waitMain('collected and moved')
  check('LIFECYCLE 4: pickup staff mark it Picked Up', psql(`select status from "Donation" where "publicNumber"=1007`) === 'PICKED_UP')
  check('the delivery step asks for the recipient organisation', (await page.locator('#recipient-organisation').count()) === 1)
  await page.click('button:has-text("Advance to next stage")')
  await page.waitForTimeout(500)
  check('delivery without a recipient is refused, with an inline message', (await main()).includes('enter the recipient organisation') && psql(`select status from "Donation" where "publicNumber"=1007`) === 'PICKED_UP')
  await page.fill('#recipient-organisation', '  Asha   Foundation ')
  await page.click('button:has-text("Advance to next stage")')
  await waitMain('delivered to asha foundation')
  check('LIFECYCLE 5: pickup staff mark it Delivered, and the recipient organisation is in the timeline', psql(`select status from "Donation" where "publicNumber"=1007`) === 'DELIVERED' && (await main()).includes('delivered to asha foundation'))
  check('the recipient name is stored in the existing status-event note (no schema change)', psql(`select note from "StatusEvent" e join "Donation" d on d.id=e."donationId" where d."publicNumber"=1007 and e.status='DELIVERED'`) === 'Delivered to Asha Foundation')
  check('no further status control once delivered', (await page.locator('button:has-text("Advance to next stage")').count()) === 0 && (await main()).includes('completed its journey'))
  check('every step was recorded against the right role', roleChain(1007) === 'SUBMITTED:DONOR,VERIFIED:ADMIN,PICKUP_ASSIGNED:ADMIN,VERIFIED:ADMIN,PICKUP_ASSIGNED:ADMIN,PICKED_UP:PICKUP_STAFF,DELIVERED:PICKUP_STAFF', roleChain(1007))
  await logout()

  // 6. The donor sees the outcome.
  await login('meera.iyer@clothrelay.test', 'demo1234')
  await page.waitForURL('**/app', { timeout: 10000 })
  await waitMain('your clothrelay journey')
  check('DASHBOARD donor: the personal overview, with Dashboard, Donate, My Donations, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Donate', 'My Donations', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))
  check('donor sidebar still says "Donor workspace"', (await body()).includes('donor workspace'))
  await page.goto(`${WEB}/`, { waitUntil: 'networkidle' })
  check('a donor still sees the "Donate Clothes" button, leading to the donation flow', (await page.locator('main a[href="/app/donate"]:has-text("Donate Clothes")').count()) > 0)
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  await waitMain('your clothrelay journey')
  const donorTotal = Number(psql(`select count(*) from "Donation" d join "User" u on u.id=d."userId" where u.email='meera.iyer@clothrelay.test'`))
  check('DASHBOARD donor: "Total donations" equals the donor’s own count in the database', (await statValue('Total donations', pad(donorTotal))) === pad(donorTotal))
  await openDetails(lifeId)
  const donorView = await main()
  check('LIFECYCLE 6: the donor sees Delivered and the recipient in their own timeline', donorView.includes('delivered') && donorView.includes('delivered to asha foundation'))
  check('a donor still sees "Start another one" on their delivered donation', donorView.includes('start another one'))
  check('...with no donor-contact panel and no status control', !donorView.includes('contact details are shown to pickup staff') && (await page.locator('button:has-text("Advance to next stage")').count()) === 0)
  const donorForged = await page.request.post(`${apiBase}/api/v1/donations/${lifeId}/status`, { data: { status: 'Delivered', recipientOrganisation: 'Me' }, headers: { Origin: WEB } })
  check('LIFECYCLE 7: a donor still cannot change a status by hand-built request (403)', donorForged.status() === 403, `status ${donorForged.status()}`)
  check('RETURN: a donor sees no "Return to previous stage" control', (await page.locator('button:has-text("Return to previous stage")').count()) === 0)
  const donorRevert = await page.request.post(`${apiBase}/api/v1/donations/${lifeId}/revert`, { data: { expectedStatus: 'Delivered' }, headers: { Origin: WEB } })
  check('RETURN: the server refuses a donor a hand-built reversal (403), and the donation stays delivered', donorRevert.status() === 403 && psql(`select status from "Donation" where "publicNumber"=1007`) === 'DELIVERED', `status ${donorRevert.status()}`)
  check('RETURN: the donor’s timeline includes the earlier correction, with no mention of who made it', donorView.includes('returned to verified from pickup assigned') && !donorView.includes('admin@clothrelay'))

  // ---- 9b. form and error-handling fixes (signed in as the donor) ------------------------------
  // Quantity: the box can be emptied while typing (it used to snap back to 1), and an empty box is reported.
  await page.goto(`${WEB}/app/donate`, { waitUntil: 'networkidle' })
  await waitMain('clothing type')
  await page.fill('#donate-quantity', '')
  check('FIX quantity: the box can be emptied while typing', (await page.inputValue('#donate-quantity')) === '')
  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(300)
  check('FIX quantity: an empty box is reported instead of silently becoming 1', (await main()).includes('quantity must be at least 1'))
  await page.fill('#donate-quantity', '25')
  check('FIX quantity: a new number can be typed', (await page.inputValue('#donate-quantity')) === '25')
  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(350)
  // Photos: a file the browser cannot decode is refused when it is picked, not later at submit.
  await page.setInputFiles('input[type=file]', { name: 'IMG_0001.heic', mimeType: 'image/heic', buffer: Buffer.from('not really an image') })
  await page.waitForTimeout(600)
  check('FIX photos: an unreadable image is refused when picked, with a clear message', (await main()).includes('could not be read here'))
  check('...and is not added to the donation', (await page.locator('img[alt^="Photo 1 of the clothes"]').count()) === 0)

  // A failed load is reported as an error with a retry, not as "donation not found".
  await page.route('**/api/v1/donations/DON-1001', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'internal', message: 'Something went wrong.' }) }))
  await page.goto(`${WEB}/app/donations/DON-1001`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const failedView = await main()
  check('FIX load errors: a server failure on the donation page is shown as an error with a retry', failedView.includes('could not load this donation') && failedView.includes('try again'))
  check('...and is not mistaken for "not found"', !failedView.includes('donation not found'))
  await page.unroute('**/api/v1/donations/DON-1001')
  await page.click('button:has-text("Try again")')
  await waitMain('donation details')
  check('...and "Try again" loads the donation once the server answers', (await main()).includes('don-1001'))

  // Profile: an address can be cleared entirely, and the profile still saves (the backend gets null).
  await page.goto(`${WEB}/app/profile`, { waitUntil: 'networkidle' })
  await waitMain('default pickup address')
  await page.click('button:has-text("Clear address")')
  check('FIX profile: "Clear address" empties every address field, the state included',
    (await page.inputValue('#profile-house')) === '' && (await page.inputValue('#profile-city')) === '' && (await page.inputValue('#profile-state')) === '')
  await page.fill('#profile-phone', '+91 91234 56780')
  await page.click('button:has-text("Save changes")')
  await waitMain('profile saved')
  check('FIX profile: a profile with the address cleared saves', (await main()).includes('profile saved'))
  check('...and the address is really removed on the server', psql(`select coalesce("addressCity", 'NULL') from "User" where email='meera.iyer@clothrelay.test'`) === 'NULL')
  await page.fill('#profile-name', 'Meera 2')
  await page.click('button:has-text("Save changes")')
  await page.waitForTimeout(400)
  check('FIX profile: the letters-only name rule applies on the profile page too', (await main()).includes('letters only'))
  await page.fill('#profile-name', 'Meera Iyer')

  // Email change needs the current password (a stolen session alone must not be able to take the account over).
  const pwInputs = page.locator('input[autocomplete="current-password"]')
  check('SECURITY email change: no extra password field while the email is unchanged', (await pwInputs.count()) === 1)
  await page.fill('#profile-email', 'meera.renamed@clothrelay.test')
  check('SECURITY email change: a current-password field appears when the email is edited', (await pwInputs.count()) === 2)
  await page.click('button:has-text("Save changes")')
  await page.waitForTimeout(400)
  check('SECURITY email change: saving without the password is refused', (await main()).includes('current password to change your email'))
  await pwInputs.first().fill('Wrong12345')
  await page.click('button:has-text("Save changes")')
  await page.waitForTimeout(900)
  check('SECURITY email change: a wrong password is refused by the server', (await main()).includes('current password is incorrect'))
  check('...and the email is unchanged in the database', psql(`select count(*) from "User" where email='meera.iyer@clothrelay.test'`) === '1')
  await pwInputs.first().fill('demo1234')
  await page.click('button:has-text("Save changes")')
  await waitMain('profile saved')
  check('SECURITY email change: the correct password changes it', psql(`select count(*) from "User" where email='meera.renamed@clothrelay.test'`) === '1')
  // Put it back (same rule applies), so the later steps can sign in with the original address.
  await page.fill('#profile-email', 'meera.iyer@clothrelay.test')
  await pwInputs.first().fill('demo1234')
  await page.click('button:has-text("Save changes")')
  await page.waitForTimeout(900)
  check('...and changing it back works the same way', psql(`select count(*) from "User" where email='meera.iyer@clothrelay.test'`) === '1')
  check('...after which the extra password field is gone again', (await pwInputs.count()) === 1)

  // Logout: a failure is reported, and the person stays signed in instead of nothing happening.
  await page.route('**/api/v1/auth/logout', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'internal', message: 'Something went wrong.' }) }))
  await page.click('button:has-text("Logout")')
  await page.waitForTimeout(600)
  check('FIX logout: a failed logout is reported', (await page.locator('body').innerText()).toLowerCase().includes('could not log out'))
  check('...and the person is still in the app', new URL(page.url()).pathname.startsWith('/app'))
  await page.unroute('**/api/v1/auth/logout')

  // ---- 10. password change, logout, login with the new password -------------------------------
  const oldHash = psql(`select "passwordHash" from "User"`)
  await page.goto(`${WEB}/app/profile`, { waitUntil: 'networkidle' })
  await waitMain('change password')
  // (the password fields are found by autocomplete role: their labels carry a decorative marker)
  const currentPw = page.locator('input[autocomplete="current-password"]')
  const newPw = page.locator('input[autocomplete="new-password"]')
  await currentPw.fill('not-my-password1')
  await newPw.nth(0).fill('Br4ndNewPass')
  await newPw.nth(1).fill('Br4ndNewPass')
  await page.click('button:has-text("Update password")')
  await page.waitForTimeout(900)
  check('wrong current password is rejected with the server’s message', (await main()).includes('current password is incorrect'))
  check('...and the stored hash did not change', psql(`select "passwordHash" from "User"`) === oldHash)
  await currentPw.fill('demo1234')
  await page.click('button:has-text("Update password")')
  await page.waitForTimeout(900)
  check('correct current password changes it', psql(`select "passwordHash" from "User"`) !== oldHash)

  await page.click('button:has-text("Logout")')
  await page.waitForURL((u) => !u.pathname.startsWith('/app'), { timeout: 8000 })
  check('logout ends the server session', psql(`select count(*) from "Session"`) === '0')
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  check('after logout /app asks for login again', page.url().endsWith('/login'))
  await login('meera.iyer@clothrelay.test', 'demo1234')
  await page.waitForTimeout(1200)
  check('the old password no longer works', page.url().endsWith('/login'))
  await login('meera.iyer@clothrelay.test', 'Br4ndNewPass')
  await page.waitForURL('**/app', { timeout: 10000 })
  check('the new password works', page.url().endsWith('/app'))

  // ---- 11. session ended by the server while the page is open ---------------------------------
  await waitMain('don-1004')
  psql(`delete from "Session"`)
  await page.click('a[href="/app/donations"]')
  await page.waitForURL('**/login', { timeout: 8000 }).catch(() => {})
  check('a session the server ended sends the user to login on their next action', page.url().endsWith('/login'))

  // ---- 12. backend unavailable: an honest error, never mock data ------------------------------
  children[0].kill('SIGTERM')
  await sleep(800)
  await login('meera.iyer@clothrelay.test', 'Br4ndNewPass')
  // A dev/preview proxy (like a Netlify rewrite) answers a dead backend with HTTP 500/502, which the
  // adapter reports as a server problem; a failure to reach the page's own origin is reported as a
  // network problem. Either is honest. What must never happen is a silent success on fake data.
  await waitBody('problem', 6000)
  const downText = await body()
  check(
    'with the backend down, login reports a server/network problem instead of succeeding',
    /ran into a problem|could not reach the server/.test(downText) && page.url().endsWith('/login'),
    downText.slice(0, 200),
  )
  await page.goto(`${WEB}/app`, { waitUntil: 'networkidle' })
  check('with the backend down the app shows the login page, not an endless splash or fake data', page.url().endsWith('/login'))
  check('no mock database was ever created in browser storage', (await storageKeys()).length === 0)

  check('every API call went to the real backend path under /api/v1', apiRequests.length > 30 && apiRequests.every((r) => /^(GET|POST|PATCH|DELETE) \/api\/v1\//.test(r)), `${apiRequests.length} requests`)
  const everything = serverLog.join('')
  check('the backend never logged a password or reset link', !/Br4ndNewPass|demo1234|reset-password\?token|token=/.test(everything))
  check('no unexpected browser errors', page_errors.length === 0, page_errors.join(' | '))

  await browser.close()
  rmSync(photoPath, { force: true })
} catch (error) {
  check('the end-to-end run completed', false, error instanceof Error ? error.message : String(error))
} finally {
  for (const child of children) child.kill('SIGTERM')
  rmSync(uploadDir, { recursive: true, force: true })
}

console.log(`\n=== END-TO-END RESULTS (frontend mode: ${FRONTEND_MODE}${DIRECT ? ', direct cross-origin API' : ', same-origin proxy'}) ===`)
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail && !r.ok ? ` — ${r.detail}` : ''}`)
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length === 0 ? 0 : 1)
