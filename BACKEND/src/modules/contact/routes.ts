import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { contactSchema } from './schemas.js'
import { createContactService } from './service.js'

export function contactRouter(deps: {
  prisma: PrismaClient
  limiters: ReturnType<typeof buildLimiters>
  now: () => Date
  newReference?: () => string
}): Router {
  const router = Router()
  const service = createContactService({
    prisma: deps.prisma,
    now: deps.now,
    ...(deps.newReference ? { newReference: deps.newReference } : {}),
  })

  // Public (no session needed), so protected by limits instead: a global ceiling first,
  // then a per-IP budget.
  const guards: RequestHandler[] = [deps.limiters.contactGlobal, deps.limiters.contactPerIp]

  router.post('/', ...guards, async (req, res) => {
    const input = contactSchema.parse(req.body)
    const { reference } = await service.submit(input)
    res.status(201).json({ reference })
  })

  return router
}
