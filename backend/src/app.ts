import cors from 'cors'
import express from 'express'

import { env } from './config/env.js'
import { healthRouter } from './routes/health.js'
import { roundtablesRouter } from './routes/roundtables.js'
import { authRouter } from './routes/auth.js'
import { recommendationsRouter } from './routes/recommendations.js'
import { topicsRouter } from './routes/topics.js'
import { errorHandler } from './utils/errors.js'

export const app = express()

app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use('/api', healthRouter)
app.use('/api', roundtablesRouter)
app.use('/api', authRouter)
app.use('/api', recommendationsRouter)
app.use('/api', topicsRouter)
app.use(errorHandler)
