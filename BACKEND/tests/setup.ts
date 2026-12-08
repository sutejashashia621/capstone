import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'
import 'dotenv/config'

// Tests only ever run against the dedicated test database.
process.env.NODE_ENV = 'test'
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. See .env.example.')
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
// Tests never talk to a real email provider, whatever a developer's .env selects (tests inject their own mailer).
process.env.MAIL_DRIVER = 'none'
// Safe defaults so the suite does not depend on a developer's .env for these.
process.env.SESSION_SECRET ??= 'test-session-secret-at-least-32-characters-long'
process.env.CORS_ORIGIN ??= 'http://localhost:5173'

// Photo files go to a throw-away directory outside the project; removed after each test file.
const photoDir = mkdtempSync(join(tmpdir(), 'clothrelay-test-photos-'))
process.env.TEST_PHOTO_DIR = photoDir
afterAll(() => {
  rmSync(photoDir, { recursive: true, force: true })
})

// Regression guard: pg warns when two queries run at once on one connection (it will become
// an error in a future major). Any such warning during a test file fails that file.
const driverWarnings: string[] = []
process.on('warning', (warning) => {
  if (/client\.query\(\) when the client is already executing a query/.test(warning.message)) {
    driverWarnings.push(warning.message)
  }
})
afterAll(() => {
  if (driverWarnings.length > 0) {
    throw new Error(`pg concurrent-query warning raised ${driverWarnings.length} time(s): queries overlapped on one connection.`)
  }
})
