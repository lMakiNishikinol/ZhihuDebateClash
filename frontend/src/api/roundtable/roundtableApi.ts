import { apiClient } from '@/api/apiClient'
import { ApiError, toApiError } from '@/api/errors'
import { API_ENDPOINTS, RECOMMENDATION_LIMIT } from '@/constants/api'
import type {
  AnalysisJobDTO,
  AnalyzeRequestDTO,
  HealthDTO,
  RecommendationResultDTO,
  RequestOptions,
  RoundtableAnalysisDTO,
  RoundtableApi,
} from './types'
import { isAnalysisJob, isHealth, isRecommendationResult, isRoundtableAnalysis } from './validate'

/**
 * 结构不符时的错误。
 *
 * 响应是字符串说明拿到的根本不是 JSON（典型场景是反向代理把 `/api` 回退成首页），
 * 与后端返回了错误体的情况要区分开，便于定位。
 */
function shapeMismatch(what: string, data: unknown): ApiError {
  if (typeof data === 'string') {
    return new ApiError(
      'INVALID_RESPONSE',
      `${what}返回的是 HTML 或文本而不是 JSON，后端可能未启动或接口路径不一致。`,
    )
  }

  return new ApiError('INVALID_RESPONSE', `${what}返回的字段不符合接口约定。`)
}

/** 整体接口 404（路由未实现或反代未转发）与业务 404 区分开。 */
function endpointError(what: string, error: unknown): ApiError {
  const apiError = toApiError(error)

  if (apiError.code === 'ENDPOINT_NOT_FOUND') {
    return new ApiError('ENDPOINT_NOT_FOUND', `${what}接口不存在：${apiError.message}`)
  }

  return apiError
}

async function request<T>(
  what: string,
  run: () => Promise<{ data: unknown }>,
  guard: (data: unknown) => data is T,
): Promise<T> {
  let data: unknown

  try {
    const response = await run()
    data = response.data
  } catch (error) {
    throw endpointError(what, error)
  }

  if (!guard(data)) throw shapeMismatch(what, data)
  return data
}

/** 真实请求实现，字段与 `backend/src/routes/` 一一对应。 */
export const httpRoundtableApi: RoundtableApi = {
  async getHealth(options: RequestOptions = {}): Promise<HealthDTO> {
    return request<HealthDTO>(
      '健康检查',
      () => apiClient.get<unknown>(API_ENDPOINTS.health, { signal: options.signal }),
      isHealth,
    )
  },

  async getRecommendations(
    limit: number,
    options: RequestOptions = {},
  ): Promise<RecommendationResultDTO> {
    const safeLimit = Math.min(
      RECOMMENDATION_LIMIT.max,
      Math.max(RECOMMENDATION_LIMIT.min, Math.trunc(limit) || RECOMMENDATION_LIMIT.defaultValue),
    )

    return request<RecommendationResultDTO>(
      '推荐问题',
      () =>
        apiClient.get<unknown>(API_ENDPOINTS.recommendations, {
          params: { limit: safeLimit },
          signal: options.signal,
        }),
      isRecommendationResult,
    )
  },

  async analyze(
    payload: AnalyzeRequestDTO,
    options: RequestOptions = {},
  ): Promise<RoundtableAnalysisDTO> {
    return request<RoundtableAnalysisDTO>(
      '圆桌分析',
      () => apiClient.post<unknown>(API_ENDPOINTS.analyze, payload, { signal: options.signal }),
      isRoundtableAnalysis,
    )
  },

  async createAnalysisJob(
    payload: AnalyzeRequestDTO,
    options: RequestOptions = {},
  ): Promise<AnalysisJobDTO> {
    return request<AnalysisJobDTO>(
      '创建分析任务',
      () =>
        apiClient.post<unknown>(API_ENDPOINTS.analysisJobs, payload, { signal: options.signal }),
      isAnalysisJob,
    )
  },

  async getAnalysisJob(jobId: string, options: RequestOptions = {}): Promise<AnalysisJobDTO> {
    return request<AnalysisJobDTO>(
      '查询分析任务',
      () =>
        apiClient.get<unknown>(`${API_ENDPOINTS.analysisJobs}/${encodeURIComponent(jobId)}`, {
          signal: options.signal,
        }),
      isAnalysisJob,
    )
  },
}
