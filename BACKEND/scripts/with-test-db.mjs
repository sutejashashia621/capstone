// Runs a command with DATABASE_URL pointed at the test database.
// Usage: node scripts/with-test-db.mjs prisma migrate deploy
import 'dotenv/config'
import { spawnSync } from 'node:child_process'

const url = process.env.TEST_DATABASE_URL
if (!url) {
  console.error('TEST_DATABASE_URL is not set.')
  process.exit(1)
}
const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''))
if (!name.endsWith('_test')) {
  console.error(`Refusing to run against "${name}": test database names must end with "_test".`)
  process.exit(1)
}

const [command, ...args] = process.argv.slice(2)
const result = spawnSync(command, args, {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url, NODE_ENV: 'test' },
})
process.exit(result.status ?? 1)
