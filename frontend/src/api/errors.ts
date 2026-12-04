import axios from 'axios'

/**
 * 后端 errorHandler 输出的统一错误体：
 * { error: { code, message, details? } }
 * 见 backend/src/utils/errors.ts
 */
interface BackendErrorBody {
  error?: {
    code?: unknown
    message?: unknown
    details?: unknown
  }
}

/** 前端侧的本地错误码，与后端 code 共用一个命名空间 */
export const LOCAL_ERROR_CODES = {
  /** 请求没有拿到任何响应，通常是断网或后端未启动 */
  network: 'NETWORK_ERROR',
  /** Axios 主动超时 */
  timeout: 'REQUEST_TIMEOUT',
  /** 调用方通过 AbortSignal 取消，例如切换搜索词时终止旧轮询 */
  cancelled: 'REQUEST_CANCELLED',
  /** HTTP 200 但响应体不符合约定结构 */
  malformed: 'MALFORMED_RESPONSE',
  /** 非 Axios 异常，兜底 */
  unknown: 'UNKNOWN_ERROR',
} as const

/** 重新提交或稍后重试有意义的情况，决定页面是否显示「重试」按钮 */
const RETRYABLE_CODES: ReadonlySet<string> = new Set([
  LOCAL_ERROR_CODES.network,
  LOCAL_ERROR_CODES.timeout,
  LOCAL_ERROR_CODES.unknown,
  'INTERNAL_ERROR',
  'UNKNOWN_ERROR',
  'NO_ZHIHU_RESULTS',
  'ZHIHU_RATE_LIMITED',
  'ANALYSIS_JOB_QUEUE_FULL',
  'ANALYSIS_JOB_NOT_FOUND',
  'ANALYSIS_JOB_TIMEOUT',
  'ANALYSIS_JOB_INTERRUPTED',
])

/** 需要重新登录的情况，页面应清空用户态并给出登录入口 */
const AUTH_CODES: ReadonlySet<string> = new Set([
  'ZHIHU_NOT_LOGGED_IN',
  'ZHIHU_SESSION_EXPIRED',
  'ZHIHU_AUTH_FAILED',
])

/**
 * 归一化后的接口错误。业务代码只依赖这个类型，不直接接触 AxiosError。
 * message 可直接展示给用户；details 仅用于控制台排查，不渲染。
 */
export class ApiError extends Error {
  readonly code: string
  readonly status?: number
  readonly details?: string
  /** 是否值得让用户重新提交 */
  readonly retryable: boolean
  /** 是否属于登录态问题 */
  readonly requiresLogin: boolean

  constructor(
    code: string,
    message: string,
    options: { status?: number; details?: string; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause })
    this.name = 'ApiError'
    this.code = code
    this.status = options.status
    this.details = options.details
    this.retryable = RETRYABLE_CODES.has(code)
    this.requiresLogin = AUTH_CODES.has(code)
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

export function isCancelledError(value: unknown): boolean {
  return value instanceof ApiError && value.code === LOCAL_ERROR_CODES.cancelled
}

/**
 * 把任意异常收敛成 ApiError。
 * 优先级：已是 ApiError → 取消 → 超时 → 无响应 → 后端错误体 → 兜底。
 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (axios.isCancel(error)) {
    return new ApiError(LOCAL_ERROR_CODES.cancelled, '请求已取消。', { cause: error })
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError(LOCAL_ERROR_CODES.timeout, '请求超时，请稍后重试。', { cause: error })
    }

    if (!error.response) {
      return new ApiError(LOCAL_ERROR_CODES.network, '无法连接服务器，请检查网络后重试。', {
        cause: error,
      })
    }

    const { status, data } = error.response
    const body = (typeof data === 'object' && data !== null ? data : {}) as BackendErrorBody
    const code = typeof body.error?.code === 'string' ? body.error.code : ''
    const message = typeof body.error?.message === 'string' ? body.error.message : ''
    const details = typeof body.error?.details === 'string' ? body.error.details : undefined

    if (code) {
      return new ApiError(code, message || '请求失败，请稍后重试。', {
        status,
        details,
        cause: error,
      })
    }

    // 没有业务码的 404 说明路由不存在，而不是「没搜到内容」：
    // 后端的业务 404 一定带 code，因此这里可以安全地按接口缺失处理。
    if (status === 404) {
      return new ApiError('ENDPOINT_NOT_FOUND', '请求的接口不存在。', {
        status,
        details,
        cause: error,
      })
    }

    // 后端异常兜底或代理层返回的非约定响应
    return new ApiError(code || 'INTERNAL_ERROR', message || '服务暂时不可用，请稍后重试。', {
      status,
      details,
      cause: error,
    })
  }

  return new ApiError(
    LOCAL_ERROR_CODES.unknown,
    error instanceof Error ? error.message : '发生未知错误，请稍后重试。',
    { cause: error },
  )
}
