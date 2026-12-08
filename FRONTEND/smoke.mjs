import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const BASE = 'http://localhost:4173'
const shell = join(
  homedir(),
  'Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell',
)

const errors = []
const results = []
const check = (name, ok, detail = '') =>
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)

const main = async (page) => (await page.locator('main').innerText()).toLowerCase()

async function waitForMain(page, needle, timeout = 6000) {
  await page
    .waitForFunction(
      (n) => (document.querySelector('main')?.innerText.toLowerCase() ?? '').includes(n),
      needle,
      { timeout },
    )
    .catch(() => {})
}

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stderr.on('data', (d) => process.stderr.write(d))

try {
  await fetch(BASE + '/').catch(() => {})
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE + '/')).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 250))
  }

  const browser = await chromium.launch({ executablePath: shell, headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })

  // Direct-URL access to donor-only screens, and what an operator must (not) see.
  const checkOperatorAccess = async (who, workspace, dashboardText) => {
    check(`${who}: sidebar says "${workspace}"`, (await page.locator('body').innerText()).toLowerCase().includes(workspace.toLowerCase()))
    for (const path of ['/app/donate', '/app/donations', '/app/donate/confirmation/DON-1001']) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' })
      await waitForMain(page, dashboardText)
      check(`${who}: ${path} redirects to their own dashboard`, page.url().endsWith('/app') && (await main(page)).includes(dashboardText), page.url())
    }
    await page.goto(BASE + '/app/donations/DON-1001', { waitUntil: 'networkidle' })
    await waitForMain(page, 'status timeline')
    const delivered = await main(page)
    check(`${who}: a delivered donation offers no "Start another one"`, delivered.includes('completed its journey') && !delivered.includes('start another one'))
    check(`${who}: the donation page links back to Operations, not to donor lists`, (await page.locator('main a[href="/app/donations"]').count()) === 0 && (await page.locator('main a[href="/app/operations"]').count()) > 0)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    const home = (await page.locator('main').innerText()).toLowerCase()
    check(`${who}: the home page offers no "Donate Clothes" button`, !home.includes('donate clothes') && home.includes('go to dashboard'))
    check(`${who}: no link to /app/donate anywhere on the home page`, (await page.locator('a[href="/app/donate"]').count()) === 0)
    await page.goto(BASE + '/app', { waitUntil: 'networkidle' })
  }

  // 1. Marketing home
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  check('home renders heading', ((await page.locator('h1').first().textContent()) ?? '').length > 3)
  check('home has nav', (await page.locator('header a:has-text("How It Works")').count()) > 0)

  // 2. Deep link (SPA fallback)
  await page.goto(BASE + '/how-it-works', { waitUntil: 'networkidle' })
  await waitForMain(page, 'collect')
  check('deep link /how-it-works', (await main(page)).includes('pickup'))

  // 3. Protected route guard
  await page.goto(BASE + '/app', { waitUntil: 'networkidle' })
  check('unauthenticated /app -> login', page.url().endsWith('/login'))

  // 4. Login
  await page.fill('#login-email', 'meera.iyer@clothrelay.test')
  await page.fill('input[type=password]', 'demo1234')
  await page.click('button[type=submit]')
  await page.waitForURL('**/app', { timeout: 8000 })
  await waitForMain(page, 'don-')
  const dash = await main(page)
  check('dashboard stats load', dash.includes('total donations') && dash.includes('items delivered'))
  check('dashboard shows seeded history', dash.includes('don-1001') && dash.includes('don-1004'))
  const navLabels = async () => (await page.locator('nav[aria-label="Dashboard"] a').allInnerTexts()).map((t) => t.trim())
  check('donor dashboard keeps its own overview', dash.includes('your clothrelay journey'))
  check('donor sidebar still says "Donor workspace"', (await page.locator('body').innerText()).toLowerCase().includes('donor workspace'))
  check('donor navigation is Dashboard, Donate, My Donations, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Donate', 'My Donations', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))

  // 5. My donations
  await page.goto(BASE + '/app/donations', { waitUntil: 'networkidle' })
  await waitForMain(page, 'don-1004')
  const list = await main(page)
  check('donations list renders rows', list.includes('don-1001') && list.includes('don-1004'))
  await page.click('button:has-text("Active")')
  await page.waitForTimeout(300)
  const filtered = await main(page)
  check(
    'filter hides delivered donations',
    filtered.includes('don-1004') && !filtered.includes('don-1001'),
  )

  // 6. Donation details: a donor sees the timeline but is not offered a status control
  await page.goto(BASE + '/app/donations/DON-1004', { waitUntil: 'networkidle' })
  await waitForMain(page, 'status timeline')
  const before = await main(page)
  check('details renders timeline', before.includes('status timeline') && before.includes('pickup'))
  check('a donor has no "Return to previous stage" control', (await page.locator('button:has-text("Return to previous stage")').count()) === 0)
  check('a donor is not offered the staff-only status control', (await page.locator('button:has-text("advance to next stage")').count()) === 0)
  check('a donor sees no donor-contact panel', !before.includes('contact details are shown to pickup staff'))
  check(
    'a donor has no Operations menu item (and the menu itself is present, so this is not vacuous)',
    (await page.locator('nav[aria-label="Dashboard"] a:has-text("My Donations")').count()) > 0 &&
      (await page.locator('nav[aria-label="Dashboard"] a:has-text("Operations")').count()) === 0,
  )

  // 6b. The donor experience is unchanged: donor-only links and buttons are still there
  await page.goto(BASE + '/app/donations/DON-1001', { waitUntil: 'networkidle' })
  await waitForMain(page, 'status timeline')
  check('a donor still sees "Start another one" on a delivered donation', (await main(page)).includes('start another one'))
  check('a donor still sees the donation page link back to their donations', (await page.locator('main a[href="/app/donations"]').count()) > 0)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  check('a donor still sees the "Donate Clothes" button, leading to the donation flow', (await page.locator('main a[href="/app/donate"]:has-text("Donate Clothes")').count()) > 0)
  await page.goto(BASE + '/app/donations', { waitUntil: 'networkidle' })
  check('a donor can open My Donations directly', page.url().endsWith('/app/donations'))

  // 7. Donate flow end to end
  await page.goto(BASE + '/app/donate', { waitUntil: 'networkidle' })
  await waitForMain(page, 'clothing type')
  check('donate step 1 clothing', (await main(page)).includes('clothing type') && (await main(page)).includes('condition'))

  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(350)
  check('step 2 photos', (await main(page)).includes('attach one or two clear pictures'))

  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(350)
  check('step 3 pickup', (await main(page)).includes('preferred pickup date'))

  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(350)
  check('pickup validation blocks empty date', (await main(page)).includes('please correct the highlighted fields'))

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  await page.fill('#pickup-date', tomorrow)
  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(450)
  check('step 4 review', (await main(page)).includes('submit donation'))

  await page.click('button:has-text("Submit Donation")')
  await page.waitForURL('**/app/donate/confirmation/**', { timeout: 10000 })
  await waitForMain(page, 'don-1005', 8000)
  const confirmation = await main(page)
  check('confirmation page shows new id', confirmation.includes('don-1005'))

  await page.goto(BASE + '/app/donations', { waitUntil: 'networkidle' })
  await waitForMain(page, 'don-1005')
  check('new donation appears in list', (await main(page)).includes('don-1005'))

  // 8. Profile
  await page.goto(BASE + '/app/profile', { waitUntil: 'networkidle' })
  await waitForMain(page, 'change password')
  const profile = await main(page)
  check('profile renders', profile.includes('default pickup address') && profile.includes('privacy'))
  check(
    'profile prefilled',
    (await page.locator('#profile-email').inputValue()) === 'meera.iyer@clothrelay.test',
  )
  await page.fill('#profile-phone', '+91 90000 00000')
  await page.click('button:has-text("Save changes")')
  await waitForMain(page, 'profile saved')
  check('profile saves', (await main(page)).includes('profile saved'))

  // 8b. Operations (mock mode): an administrator sees every donor's donations and can verify one
  await page.click('button:has-text("Logout")')
  await page.waitForTimeout(500)
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await page.fill('#login-email', 'admin@clothrelay.test')
  await page.fill('input[type=password]', 'admin1234')
  await page.click('button[type=submit]')
  await page.waitForURL('**/app', { timeout: 8000 })
  await page.waitForSelector('nav[aria-label="Dashboard"] a:has-text("My Donations")', { timeout: 5000 }).catch(() => {})
  check('an administrator sees the Operations menu item', (await page.locator('nav[aria-label="Dashboard"] a:has-text("Operations")').count()) > 0)
  await waitForMain(page, 'operations overview')
  const adminDash = await main(page)
  check('admin dashboard shows overall operational statistics', adminDash.includes('operations overview') && adminDash.includes('total donations') && adminDash.includes('to verify') && adminDash.includes('by stage'))
  check('admin dashboard has a clear link to Operations', (await page.locator('main a:has-text("Open Operations")').count()) > 0)
  await checkOperatorAccess('admin', 'Admin workspace', 'operations overview')
  check('admin navigation is Dashboard, Operations, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Operations', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))
  await page.goto(BASE + '/app/operations', { waitUntil: 'networkidle' })
  await waitForMain(page, 'don-1004')
  const ops = await main(page)
  check('operations lists all donors’ donations with donor contact', ops.includes('don-1001') && ops.includes('don-1004') && ops.includes('meera iyer'))
  await page.click('button:has-text("Submitted")')
  await page.waitForTimeout(400)
  const queue = await main(page)
  check('stage filter narrows the queue', queue.includes('don-1004') && !queue.includes('don-1001'))
  await page.goto(BASE + '/app/donations/DON-1004', { waitUntil: 'networkidle' })
  await waitForMain(page, 'status timeline')
  check('an administrator sees the donor contact panel', (await main(page)).includes('meera iyer'))
  await page.click('button:has-text("advance to next stage")')
  await page.waitForTimeout(600)
  check('the administrator can verify the donation', (await main(page)).includes('item list and photos reviewed'))
  check('an administrator sees "Return to previous stage"', (await page.locator('button:has-text("Return to previous stage")').count()) === 1)
  await page.click('button:has-text("Return to previous stage")')
  await page.waitForSelector('div[role="alertdialog"]', { timeout: 5000 })
  const returnDialog = (await page.locator('div[role="alertdialog"]').innerText()).toLowerCase()
  check('the confirmation shows the current and target stages', returnDialog.includes('current stage') && returnDialog.includes('verified') && returnDialog.includes('return to') && returnDialog.includes('submitted'))
  await page.click('div[role="alertdialog"] button:has-text("Cancel")')
  check('Cancel changes nothing', (await page.locator('div[role="alertdialog"]').count()) === 0 && (await main(page)).includes('item list and photos reviewed') && !(await main(page)).includes('returned to submitted'))
  await page.click('button:has-text("Return to previous stage")')
  await page.waitForSelector('div[role="alertdialog"]', { timeout: 5000 })
  await page.fill('#reversal-reason', 'Mock check')
  await page.click('div[role="alertdialog"] button:has-text("Return to Submitted")')
  await waitForMain(page, 'returned to submitted from verified')
  check('the administrator can return it to the previous stage, and the correction is on the timeline', (await main(page)).includes('returned to submitted from verified') && (await main(page)).includes('reason: mock check'))
  check('at the first stage there is nothing to return to', (await page.locator('button:has-text("Return to previous stage")').count()) === 0)
  await page.click('button:has-text("Advance to next stage")')
  await waitForMain(page, 'item list and photos reviewed')

  // 8c. Pickup staff dashboard (mock mode)
  await page.click('button:has-text("Logout")')
  await page.waitForTimeout(500)
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await page.fill('#login-email', 'staff@clothrelay.test')
  await page.fill('input[type=password]', 'staff1234')
  await page.click('button[type=submit]')
  await page.waitForURL('**/app', { timeout: 8000 })
  await waitForMain(page, 'pickups & deliveries')
  await waitForMain(page, 'meera iyer')
  const staffDash = await main(page)
  check('pickup staff dashboard shows pickups and deliveries', staffDash.includes('to collect') && staffDash.includes('to deliver') && staffDash.includes('awaiting delivery'))
  check('...with the donor’s contact on the donations to handle', staffDash.includes('meera iyer'))
  await checkOperatorAccess('pickup staff', 'Pickup staff workspace', 'pickups & deliveries')
  check('pickup staff navigation is Dashboard, Operations, Profile (plus Logout)', JSON.stringify(await navLabels()) === JSON.stringify(['Dashboard', 'Operations', 'Profile']) && (await page.locator('button:has-text("Logout")').count()) > 0, JSON.stringify(await navLabels()))
  await page.goto(BASE + '/app/donations/DON-1003', { waitUntil: 'networkidle' })
  await waitForMain(page, 'status timeline')
  check('pickup staff never see "Return to previous stage"', (await page.locator('button:has-text("Return to previous stage")').count()) === 0 && !(await main(page)).includes('correct a mistake'))
  await page.goto(BASE + '/app', { waitUntil: 'networkidle' })
  await waitForMain(page, 'pickups & deliveries')
  check('pickup staff dashboard links to Operations', (await page.locator('main a:has-text("Open Operations")').count()) > 0)

  // 9. 404
  await page.goto(BASE + '/totally-unknown', { waitUntil: 'networkidle' })
  await waitForMain(page, '404')
  check('404 page', (await main(page)).includes('404'))

  // 10. Mobile drawer
  await page.goto(BASE + '/app/donations', { waitUntil: 'networkidle' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await page.click('button[aria-label="Open navigation menu"]')
  check('mobile drawer opens', await page.locator('div[role="dialog"]').isVisible())
  await page.click('div[role="dialog"] a:has-text("Dashboard")')
  await page.waitForTimeout(500)
  check('drawer closes on navigate', (await page.locator('div[role="dialog"]').count()) === 0)

  await page.screenshot({ path: '/tmp/clothrelay-final.png' })
  await browser.close()
} catch (e) {
  results.push(`FAIL  fatal: ${e.message}`)
} finally {
  server.kill('SIGTERM')
}

console.log('\n=== SMOKE RESULTS ===')
for (const r of results) console.log(r)
console.log(`\nconsole/page errors: ${errors.length}`)
for (const e of errors.slice(0, 10)) console.log('  ' + e)
process.exit(results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
