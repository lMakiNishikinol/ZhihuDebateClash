import { apiClient } from '@/api/apiClient'
import { ApiError, LOCAL_ERROR_CODES, toApiError } from '@/api/errors'
import type { Source, SubViewpoint } from './types'

/**
 * 看山对话。
 *
 * 服务端无状态：这一桌的观点、来源和最近几轮对话都由前端一起带上去。
 * 所以这里不做会话管理，只负责把契约拼对、把响应校验到能渲染的最小集。
 */

export interface KanshanSeatPayload {
  viewpointId?: string
  label: string
  summary: string
  subViewpoints?: Array<Pick<SubViewpoint, 'label' | 'summary' | 'conditions' | 'risks'>>
  sources: Array<Pick<Source, 'id' | 'title' | 'url' | 'excerpt'>>
}

export interface KanshanChatTurn {
  role: 'user' | 'kanshan'
  text: string
}

export interface KanshanChatRequest {
  topic: string
  question: string
  seat: KanshanSeatPayload
  history: KanshanChatTurn[]
}

export interface KanshanCitation {
  sourceId: string
  title: string
  url: string
}

export type KanshanReplyMode = 'mock' | 'live' | 'fallback'

export interface KanshanRefusal {
  reason: 'NO_SOURCE' | 'TOO_VAGUE'
  message: string
  suggestions: string[]
}

export interface KanshanChatReply {
  threadId: string
  answer: string
  citations: KanshanCitation[]
  /** 回答里是否有可核对到本桌来源的引用 */
  grounded: boolean
  mode: KanshanReplyMode
  warnings: string[]
  refusal?: KanshanRefusal
}

export interface ChatRequestOptions {
  signal?: AbortSignal
}

export async function askKanshan(
  input: KanshanChatRequest,
  options: ChatRequestOptions = {},
): Promise<KanshanChatReply> {
  try {
    const { data } = await apiClient.post<unknown>('/roundtables/chat', input, {
      signal: options.signal,
      // 生成回答比普通查询慢，单轮实测 3-6 秒，留足余量
      timeout: 45_000,
    })
    return assertReply(data)
  } catch (error) {
    throw toApiError(error)
  }
}

function malformedResponse(detail: string): ApiError {
  return new ApiError(LOCAL_ERROR_CODES.malformed, '看山返回了无法识别的数据，请稍后重试。', {
    details: detail,
  })
}

/** 只校验渲染真正依赖的字段，其余交给后端 Zod 保证 */
function assertReply(data: unknown): KanshanChatReply {
  if (typeof data !== 'object' || data === null) {
    throw malformedResponse('响应体不是对象')
  }

  const reply = data as Partial<KanshanChatReply>
  if (typeof reply.answer !== 'string') {
    throw malformedResponse('缺少 answer')
  }
  if (!Array.isArray(reply.citations)) {
    throw malformedResponse('citations 不是数组')
  }

  return data as KanshanChatReply
}
