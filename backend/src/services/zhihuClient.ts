import axios, { type AxiosInstance } from 'axios'

import { env } from '../config/env.js'
import { AppError } from '../utils/errors.js'

export interface ZhihuSearchItem {
  ContentID?: string
  Title?: string
  ContentType?: string
  ContentText?: string
  Url?: string
  AuthorName?: string
  VoteUpCount?: number
  FavoriteCount?: number
  CommentCount?: number
  AuthorityLevel?: string | number
  EditTime?: number
}

export interface ZhihuSearchResponse {
  Code?: number
  Message?: string
  Data?: {
    Items?: ZhihuSearchItem[]
  }
}

export interface ZhihuAnswerItem {
  ContentType?: string
  ContentToken?: string
  Url?: string
  Summary?: string
  CommentCount?: number
  VoteUpCount?: number
  FavoriteCount?: number
  AuthorityLevel?: string | number
  EditTime?: number
}

export interface ZhihuQuestionAnswersResponse {
  Code?: number
  Message?: string
  Data?: {
    Items?: ZhihuAnswerItem[]
    Paging?: {
      IsEnd?: boolean
      NextOffset?: number
    }
  }
}

export interface ZhihuHotItem {
  Title: string
  Url: string
  ThumbnailUrl: string
  Summary: string
}

export interface ZhihuHotListResponse {
  Code?: number
  Message?: string
  Data?: {
    Total?: number
    Items?: ZhihuHotItem[]
  }
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

export class ZhihuClient {
  private readonly http: AxiosInstance

  constructor() {
    this.http = axios.create({
      baseURL: env.ZHIHU_API_BASE,
      timeout: env.REQUEST_TIMEOUT_MS,
    })
  }

  private getHeaders() {
    if (!env.ZHIHU_ACCESS_SECRET) {
      throw new AppError(503, 'ZHIHU_NOT_CONFIGURED', '后端尚未配置知乎 Access Secret。')
    }

    return {
      Authorization: `Bearer ${env.ZHIHU_ACCESS_SECRET}`,
      'X-Request-Timestamp': Math.floor(Date.now() / 1000).toString(),
      'Content-Type': 'application/json',
    }
  }

  async search(query: string, count: number) {
    try {
      const response = await this.http.get<ZhihuSearchResponse>('/api/v1/content/zhihu_search', {
        headers: this.getHeaders(),
        params: { Query: query, Count: count },
      })
      if (response.data.Code && response.data.Code !== 0) {
        throw new AppError(502, 'ZHIHU_UPSTREAM_ERROR', response.data.Message || '知乎搜索返回错误。')
      }
      return response.data
    } catch (error) {
      throw this.toUpstreamError(error, '知乎搜索暂时不可用。')
    }
  }

  async questionAnswers(questionUrl: string, limit: number, offset = 0) {
    try {
      const response = await this.http.get<ZhihuQuestionAnswersResponse>('/api/v1/content/question_answers', {
        headers: this.getHeaders(),
        params: { QuestionUrl: questionUrl, Offset: offset, Limit: limit },
      })
      if (response.data.Code && response.data.Code !== 0) {
        throw new AppError(502, 'ZHIHU_UPSTREAM_ERROR', response.data.Message || '知乎回答摘要返回错误。')
      }
      return response.data
    } catch (error) {
      throw this.toUpstreamError(error, '知乎回答摘要暂时不可用。')
    }
  }

  async hotList(limit: number) {
    try {
      const response = await this.http.get<ZhihuHotListResponse>('/api/v1/content/hot_list', {
        headers: this.getHeaders(),
        params: { Limit: Math.min(30, Math.max(1, limit)) },
      })
      if (response.data.Code && response.data.Code !== 0) {
        throw new AppError(502, 'ZHIHU_UPSTREAM_ERROR', response.data.Message || '知乎热榜返回错误。')
      }
      return response.data
    } catch (error) {
      throw this.toUpstreamError(error, '知乎热榜暂时不可用。')
    }
  }

  /** 对话消息。`assistant` 用于回放多轮历史，直答接口与 OpenAI 兼容 */
  async chatCompletion(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) {
    try {
      const response = await this.http.post<ChatCompletionResponse>(
        '/v1/chat/completions',
        { model: env.AI_MODEL, messages, stream: false },
        { headers: this.getHeaders() },
      )
      const content = response.data.choices?.[0]?.message?.content?.trim()
      if (!content) {
        throw new AppError(502, 'AI_EMPTY_RESPONSE', '知乎直答没有返回有效内容。')
      }
      return content
    } catch (error) {
      if (error instanceof AppError) {
        throw error
      }
      throw this.toUpstreamError(error, '知乎直答暂时不可用。')
    }
  }

  private toUpstreamError(error: unknown, message: string) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      const upstreamMessage = this.extractUpstreamMessage(error.response?.data)
      if (status === 429 || /rate limit/i.test(upstreamMessage)) {
        return new AppError(429, 'ZHIHU_RATE_LIMITED', '知乎接口触发频率限制，请稍后重试。', { status })
      }
      if (status === 401 || /authorization failed/i.test(upstreamMessage)) {
        return new AppError(401, 'ZHIHU_AUTH_FAILED', '知乎 Access Secret 未通过校验。', { status })
      }
      return new AppError(502, 'ZHIHU_UPSTREAM_ERROR', message, {
        status,
      })
    }
    return error instanceof AppError
      ? error
      : new AppError(502, 'ZHIHU_UPSTREAM_ERROR', message)
  }

  private extractUpstreamMessage(data: unknown) {
    if (!data || typeof data !== 'object') {
      return ''
    }
    const record = data as Record<string, unknown>
    if (typeof record.Message === 'string') {
      return record.Message
    }
    const nestedError = record.error
    if (nestedError && typeof nestedError === 'object' && typeof (nestedError as Record<string, unknown>).message === 'string') {
      return (nestedError as Record<string, string>).message
    }
    return ''
  }
}
