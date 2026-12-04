import { Router } from 'express'

import { analyzeRoundtable } from '../services/analysisService.js'
import { createAnalysisJob, getAnalysisJob } from '../services/analysisJobService.js'
import { AppError } from '../utils/errors.js'

export const roundtablesRouter = Router()

roundtablesRouter.post('/roundtables/analyze', async (request, response, next) => {
  try {
    const result = await analyzeRoundtable(request.body)
    response.json(result)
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

roundtablesRouter.post('/roundtables/analyze/jobs', async (request, response, next) => {
  try {
    const job = await createAnalysisJob(request.body)
    response.status(202).json(job)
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

roundtablesRouter.get('/roundtables/analyze/jobs/:jobId', async (request, response, next) => {
  try {
    response.json(await getAnalysisJob(request.params.jobId))
  } catch (error) {
    next(error)
  }
})
