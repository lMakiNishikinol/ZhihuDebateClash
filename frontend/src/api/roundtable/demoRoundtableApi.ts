import { ApiError } from '@/api/errors'
import {
  buildDemoAnalysis,
  buildDemoQueuedJob,
  buildDemoSucceededJob,
  demoHealth,
  demoRecommendations,
} from './demoFixtures'
import type {
  AnalysisJobDTO,
  AnalyzeRequestDTO,
  HealthDTO,
  RecommendationResultDTO,
  RequestOptions,
  RoundtableAnalysisDTO,
  RoundtableApi,
} from './types'

/**
 * 离线演示适配器。
 *
 * 与真实实现同契约、同数据结构，只把网络换成固定数据，
 * 因此页面与映射层不需要区分两种模式。
 * 不发起任何网络请求，也不读取任何凭据。
 */

const DEFAULT_LATENCY_MS = 180

function delay(ms: number, options: RequestOptions = {}): Promise<void> {
  if (ms <= 0) return Promise.resolve()

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      options.signal?.removeEventListener('abort', handleAbort)
      resolve()
    }, ms)

    function handleAbort() {
      clearTimeout(timer)
      reject(new ApiError('REQUEST_CANCELLED', '请求已取消。'))
    }

    if (options.signal?.aborted) {
      handleAbort()
      return
    }
    options.signal?.addEventListener('abort', handleAbort, { once: true })
  })
}

function normalizeQuery(payload: AnalyzeRequestDTO): string {
  const query = payload.query?.trim() ?? ''
  if (!query) throw new ApiError('INVALID_REQUEST', 'query 不能为空。')
  if (query.length > 300) throw new ApiError('INVALID_REQUEST', 'query 不能超过 300 个字符。')
  return query
}

export function createDemoRoundtableApi(latencyMs: number = DEFAULT_LATENCY_MS): RoundtableApi {
  return {
    async getHealth(options: RequestOptions = {}): Promise<HealthDTO> {
      await delay(latencyMs, options)
      return demoHealth
    },

    async getRecommendations(
      limit: number,
      options: RequestOptions = {},
    ): Promise<RecommendationResultDTO> {
      await delay(latencyMs, options)
      return {
        ...demoRecommendations,
        items: demoRecommendations.items.slice(0, Math.max(1, limit)),
      }
    },

    async analyze(
      payload: AnalyzeRequestDTO,
      options: RequestOptions = {},
    ): Promise<RoundtableAnalysisDTO> {
      const query = normalizeQuery(payload)
      await delay(latencyMs * 3, options)
      return buildDemoAnalysis(query)
    },

    async createAnalysisJob(
      payload: AnalyzeRequestDTO,
      options: RequestOptions = {},
    ): Promise<AnalysisJobDTO> {
      const query = normalizeQuery(payload)
      await delay(latencyMs, options)
      return buildDemoQueuedJob(query)
    },

    async getAnalysisJob(jobId: string, options: RequestOptions = {}): Promise<AnalysisJobDTO> {
      await delay(latencyMs, options)

      if (jobId !== 'demo-job') {
        throw new ApiError('ANALYSIS_JOB_NOT_FOUND', '任务不存在或已过期。')
      }

      return buildDemoSucceededJob('演示问题')
    },
  }
}

/** 演示模式下默认使用的适配器。 */
export const demoRoundtableApi: RoundtableApi = createDemoRoundtableApi()
