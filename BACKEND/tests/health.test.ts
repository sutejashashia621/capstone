import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'
import { memoryMailer, storage } from './helpers.js'

afterAll(async () => {
  await prisma.$disconnect()
})

describe('GET /api/v1/health', () => {
  it('reports the database as up when PostgreSQL answers', async () => {
    const app = createApp({
      prisma,
      photoStorage: storage,
      mailer: memoryMailer,
      checkDatabase: async () => {
        await prisma.$queryRaw`SELECT 1`
      },
    })
    const res = await request(app).get('/api/v1/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', database: 'up' })
  })

  it('returns 503 without leaking details when the database is down', async () => {
    const app = createApp({ prisma, photoStorage: storage,
      mailer: memoryMailer, checkDatabase: async () => Promise.reject(new Error('secret connection string')) })
    const res = await request(app).get('/api/v1/health')
    expect(res.status).toBe(503)
    expect(JSON.stringify(res.body)).not.toContain('secret')
  })

  it('answers unknown routes with the API error shape', async () => {
    const app = createApp({ prisma, photoStorage: storage,
      mailer: memoryMailer, checkDatabase: async () => {} })
    const res = await request(app).get('/api/v1/nope')
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('not_found')
  })
})
