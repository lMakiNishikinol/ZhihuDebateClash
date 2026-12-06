import { Router } from 'express'

import { env } from '../config/env.js'

export const healthRouter = Router()

healthRouter.get('/health', (_request, response) => {
  response.json({
    ok: true,
    version: '0.1.0',
    mockMode: env.MOCK_MODE,
    stateStore: 'memory',
    oauthSessionStore: 'encrypted-file',
    jobRecovery: 'file-snapshot',
  })
})
