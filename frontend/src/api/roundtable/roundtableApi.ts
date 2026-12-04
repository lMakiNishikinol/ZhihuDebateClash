import { apiClient } from '@/api/apiClient'
import { ApiError, LOCAL_ERROR_CODES, toApiError } from '@/api/errors'
import type {
  AnalysisJob,
  AnalyzeRequestInput,
  AnalysisJobStatus,
  QuestionRecommendationResponse,
} from './types'

const JOB_STATUSES: ReadonlySet<string> = new Set<AnalysisJobStatus>([
  'queued',
  'running',
  'succeeded',
  'failed',
])

/** 推荐问题的 limit 合法区间，与后端 parseLimit 一致 */
const RECOMMENDATION_LIMIT_MIN = 1
const RECOMMENDATION_LIMIT_MAX = 12

export interface RequestOptions {
  /** 用于在切换搜索词、卸载页面时取消旧请求 */
  signal?: AbortSignal
}

/**
 * 创建异步深度分析任务，立即返回 202 与初始快照。
 * 真正的分析在后端进程内执行，需要用 getAnalysisJob 轮询。
 */
export async function createAnalysisJob(
  input: AnalyzeRequestInput,
  options: RequestOptions = {},
): Promise<AnalysisJob> {
  try {
    const { data } = await apiClient.post<unknown>('/roundtables/analyze/jobs', input, {
      signal: options.signal,
    })
    return assertAnalysisJob(data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** 查询任务状态。终态后仍需再请求一次才能拿到 result 或 error */
export async function getAnalysisJob(
  jobId: string,
  options: RequestOptions = {},
): Promise<AnalysisJob> {
  try {
    const { data } = await apiClient.get<unknown>(
      `/roundtables/analyze/jobs/${encodeURIComponent(jobId)}`,
      { signal: options.signal },
    )
    return assertAnalysisJob(data)
  } catch (error) {
    throw toApiError(error)
  }
}

/**
 * 搜索页推荐问题。不要求登录：无 OAuth 时后端返回热榜或静态兜底。
 * 前端应始终渲染 items，不因 personalized=false 隐藏推荐区。
 */
export async function getQuestionRecommendations(
  limit = 4,
  options: RequestOptions = {},
): Promise<QuestionRecommendationResponse> {
  if (
    !Number.isInteger(limit) ||
    limit < RECOMMENDATION_LIMIT_MIN ||
    limit > RECOMMENDATION_LIMIT_MAX
  ) {
    // 提前拦截，避免为一个必然 400 的参数发请求
    throw new ApiError(
      'INVALID_REQUEST',
      `推荐问题数量必须是 ${RECOMMENDATION_LIMIT_MIN} 到 ${RECOMMENDATION_LIMIT_MAX} 之间的整数。`,
    )
  }

  try {
    const { data } = await apiClient.get<unknown>('/recommendations/questions', {
      params: { limit },
      signal: options.signal,
    })
    return assertRecommendationResponse(data)
  } catch (error) {
    throw toApiError(error)
  }
}

function malformedResponse(detail: string): ApiError {
  return new ApiError(LOCAL_ERROR_CODES.malformed, '服务返回了无法识别的数据，请稍后重试。', {
    details: detail,
  })
}

/**
 * 只校验轮询与渲染真正依赖的字段：jobId、status、progress。
 * result 内部结构由后端 Zod 保证，前端不做全量校验，避免重复维护规则。
 */
function assertAnalysisJob(data: unknown): AnalysisJob {
  if (typeof data !== 'object' || data === null) {
    throw malformedResponse('响应体不是对象')
  }

  const job = data as Partial<AnalysisJob>
  if (typeof job.jobId !== 'string' || job.jobId === '') {
    throw malformedResponse('缺少 jobId')
  }
  if (typeof job.status !== 'string' || !JOB_STATUSES.has(job.status)) {
    throw malformedResponse(`未知任务状态：${String(job.status)}`)
  }
  if (job.status === 'succeeded' && !job.result) {
    throw malformedResponse('任务已完成但缺少 result')
  }

  return data as AnalysisJob
}

function assertRecommendationResponse(data: unknown): QuestionRecommendationResponse {
  if (typeof data !== 'object' || data === null) {
    throw malformedResponse('响应体不是对象')
  }

  const payload = data as Partial<QuestionRecommendationResponse>
  if (!Array.isArray(payload.items)) {
    throw malformedResponse('items 不是数组')
  }

  return data as QuestionRecommendationResponse
}
