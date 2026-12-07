import { Router } from 'express'

import { runKanshanChat } from '../services/chat/chatGraph.js'
import { AppError } from '../utils/errors.js'

export const chatRouter = Router()

/**
 * 看山对话：一问一答，无状态。
 *
 * 错误约定与其它路由一致：ZodError → 400 INVALID_REQUEST，
 * AppError 原样上抛（沿用 ZHIHU_* 与 INTERNAL_ERROR 错误码），不新造一套。
 */
chatRouter.post('/roundtables/chat', async (request, response, next) => {
  try {
    response.json(await runKanshanChat(request.body))
  } catch (error) {
    if (error instanceof AppError) {
      next(error)
      return
    }

    if (error instanceof Error && error.name === 'ZodError') {
      next(new AppError(400, 'INVALID_REQUEST', '请求参数不符合接口要求。', error.message))
      return
    }

    next(error)
  }
})
