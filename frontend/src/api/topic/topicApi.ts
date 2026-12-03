import { apiClient } from '@/api/apiClient'
import { ApiError, toApiError } from '@/api/errors'
import { API_ENDPOINTS } from '@/constants/api'
import type {
  CreateDiscussionRequest,
  Discussion,
  HealthResponse,
  TopicApi,
  TopicListResponse,
} from './types'
import { isDiscussion, isHealthResponse, isTopicListResponse } from './validate'

/**
 * 结构不符时统一抛 `INVALID_RESPONSE`。
 *
 * 这类错误重试不会自愈（典型情况是反向代理把 `/api` 回退成了首页 HTML），
 * 因此文案映射里不提供重试入口，避免用户反复点「重试」。
 * 响应是字符串时说明拿到的根本不是 JSON，给出更具体的排查方向。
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

/**
 * 整体接口返回 404 时改用 `ENDPOINT_NOT_FOUND`。
 *
 * `toApiError` 按契约把 404 统一映射成 `PRESET_NOT_FOUND`（用于「某个预制议题
 * 不存在」），但列表、健康检查这类接口没有「单个资源」的概念：404 只可能表示
 * 路由未实现或反向代理没转发。若沿用预制议题的文案，用户会看到「该演示议题可能
 * 已被移除」，与真实原因无关。
 */
function endpointError(error: unknown, what: string): ApiError {
  const apiError = toApiError(error)

  if (apiError.status === 404) {
    return new ApiError('ENDPOINT_NOT_FOUND', `${what}接口返回 404。`, {
      status: 404,
      cause: error,
    })
  }

  return apiError
}

/** 发出请求并取出响应体；失败时按「整体接口」语义归一化错误。 */
function requestData<T>(what: string, request: Promise<{ data: T }>): Promise<T> {
  return request.then(
    (response) => response.data,
    (error: unknown) => {
      throw endpointError(error, what)
    },
  )
}

/**
 * 真实请求实现。
 *
 * 只负责发出契约草案里约定的请求并校验结构；
 * 具体错误码归一化由 `@/api/errors` 的拦截器与上面的 `endpointError` 完成。
 */
export const httpTopicApi: TopicApi = {
  async getHealth(): Promise<HealthResponse> {
    const data = await requestData<unknown>(
      '健康检查',
      apiClient.get<unknown>(API_ENDPOINTS.health),
    )
    if (!isHealthResponse(data)) throw shapeMismatch('健康检查', data)
    return { status: data.status }
  },

  async getPresets(): Promise<TopicListResponse> {
    const data = await requestData<unknown>(
      '议题列表',
      apiClient.get<unknown>(API_ENDPOINTS.topicPresets),
    )
    if (!isTopicListResponse(data)) throw shapeMismatch('议题列表', data)
    return data
  },

  async searchTopics(query: string): Promise<TopicListResponse> {
    const keyword = query.trim()
    if (!keyword) {
      throw new ApiError('INVALID_INPUT', '搜索关键词不能为空。')
    }

    const data = await requestData<unknown>(
      '搜索结果',
      apiClient.get<unknown>(API_ENDPOINTS.topicSearch, { params: { q: keyword } }),
    )
    if (!isTopicListResponse(data)) throw shapeMismatch('搜索结果', data)
    return data
  },

  async createDiscussion(request: CreateDiscussionRequest): Promise<Discussion> {
    const presetId = request.presetId?.trim()
    const questionUrl = request.questionUrl?.trim()

    // 契约要求 presetId 与 questionUrl 恰好一个非空，前端先做一次明确校验。
    if (Boolean(presetId) === Boolean(questionUrl)) {
      throw new ApiError('INVALID_INPUT', '需要且只能提供预制议题 ID 或问题链接其中之一。')
    }

    // 这个接口的 404 语义确实是「预制议题不存在」，因此不走 endpointError。
    const { data } = await apiClient.post<unknown>(
      API_ENDPOINTS.discussions,
      presetId ? { presetId } : { questionUrl },
    )
    if (!isDiscussion(data)) throw shapeMismatch('讨论', data)

    // `edges` 属于前端提案字段，遵循契约的后端不会返回；
    // 在校验通过后统一补成空数组，消费方不必各自兜底。
    return { ...data, edges: data.edges ?? [] }
  },
}
