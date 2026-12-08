import { describe, expect, it } from 'vitest'
import { parseEnv } from '../src/config/env.js'

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/clothrelay_dev',
  SESSION_SECRET: 'x'.repeat(32),
  CORS_ORIGIN: 'http://localhost:5173, https://clothrelay.example',
}

describe('parseEnv', () => {
  it('accepts a valid configuration and applies defaults', () => {
    const env = parseEnv(valid)
    expect(env.PORT).toBe(4000)
    expect(env.UPLOAD_DIR).toBe('./uploads')
    expect(env.CORS_ORIGIN).toEqual(['http://localhost:5173', 'https://clothrelay.example'])
  })

  it('reports every problem at once', () => {
    expect(() => parseEnv({ NODE_ENV: 'development' })).toThrow(/DATABASE_URL[\s\S]*SESSION_SECRET[\s\S]*CORS_ORIGIN/)
  })

  it('rejects short session secrets and non-postgres URLs', () => {
    expect(() => parseEnv({ ...valid, SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/)
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mysql://u:p@localhost/x' })).toThrow(/DATABASE_URL/)
  })

  it('keeps tests and development databases apart', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'test' })).toThrow(/must end with "_test"/)
    expect(() =>
      parseEnv({ ...valid, DATABASE_URL: 'postgresql://u:p@localhost:5432/clothrelay_test' }),
    ).toThrow(/test database/)
    expect(
      parseEnv({ ...valid, NODE_ENV: 'test', DATABASE_URL: 'postgresql://u:p@localhost:5432/clothrelay_test' }).NODE_ENV,
    ).toBe('test')
  })
})

describe('mail and password-reset settings', () => {
  const testDb = 'postgresql://u:p@localhost:5432/clothrelay_test'

  it('defaults to console delivery in development and none elsewhere', () => {
    expect(parseEnv(valid).MAIL_DRIVER).toBe('console')
    expect(parseEnv({ ...valid, NODE_ENV: 'test', DATABASE_URL: testDb }).MAIL_DRIVER).toBe('none')
    expect(parseEnv({ ...valid, NODE_ENV: 'production' }).MAIL_DRIVER).toBe('none')
  })

  it('refuses the console driver anywhere but development', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production', MAIL_DRIVER: 'console' })).toThrow(/only allowed with NODE_ENV=development/)
    expect(() => parseEnv({ ...valid, NODE_ENV: 'test', DATABASE_URL: testDb, MAIL_DRIVER: 'console' })).toThrow(/development/)
    expect(parseEnv({ ...valid, MAIL_DRIVER: 'console' }).MAIL_DRIVER).toBe('console')
  })

  it('rejects unknown mail drivers', () => {
    expect(() => parseEnv({ ...valid, MAIL_DRIVER: 'smtp' })).toThrow(/MAIL_DRIVER/)
  })

  it('derives the reset page from the first allowed origin unless overridden', () => {
    expect(parseEnv(valid).PASSWORD_RESET_URL).toBe('http://localhost:5173/reset-password')
    expect(parseEnv({ ...valid, PASSWORD_RESET_URL: 'https://app.example/reset' }).PASSWORD_RESET_URL).toBe('https://app.example/reset')
    expect(() => parseEnv({ ...valid, PASSWORD_RESET_URL: 'nope' })).toThrow(/PASSWORD_RESET_URL/)
  })

  it('bounds the reset link lifetime', () => {
    expect(parseEnv(valid).PASSWORD_RESET_TTL_MINUTES).toBe(60)
    expect(parseEnv({ ...valid, PASSWORD_RESET_TTL_MINUTES: '15' }).PASSWORD_RESET_TTL_MINUTES).toBe(15)
    for (const bad of ['1', '0', '99999', 'abc']) {
      expect(() => parseEnv({ ...valid, PASSWORD_RESET_TTL_MINUTES: bad })).toThrow(/PASSWORD_RESET_TTL_MINUTES/)
    }
  })
})
