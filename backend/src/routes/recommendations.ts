import { Router } from 'express'

import { env } from '../config/env.js'
import { getQuestionRecommendations } from '../services/recommendationService.js'
import { getSession, type ZhihuSession } from '../services/zhihuOAuthService.js'
import { readCookie } from '../utils/cookies.js'
import { AppError } from '../utils/errors.js'

export const recommendationsRouter = Router()

recommendationsRouter.use((_request, response, next) => {
  response.setHeader('Cache-Control', 'private, no-store')
  next()
})

recommendationsRouter.get('/recommendations/questions', async (request, response, next) => {
  try {
    const limit = parseLimit(request.query.limit)
    const session = await getOptionalSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    response.json(await getQuestionRecommendations(session, limit))
  } catch (error) {
    next(error)
  }
})

async function getOptionalSession(sessionId: string | undefined): Promise<ZhihuSession | undefined> {
  if (!sessionId) {
    return undefined
  }
  try {
    return await getSession(sessionId)
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      return undefined
    }
    throw error
  }
}

function parseLimit(value: unknown) {
  const raw = Array.isArray(value) ? value[0] : value
  const limit = Number(typeof raw === 'string' && raw.trim() ? raw : 4)
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) {
    throw new AppError(400, 'INVALID_REQUEST', 'limit 必须是 1 到 12 之间的整数。')
  }
  return limit
}
