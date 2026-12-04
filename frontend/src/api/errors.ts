import axios from 'axios'
import { isApiErrorCode } from '@/constants/api'
import type { ApiErrorCode, ApiErrorPayload } from '@/types/api'

/**
 * 统一的接口错误。
 *
 * 所有从请求层抛出的错误都会先归一化成 `ApiError`，
 * 页面与 Store 只处理 `code`，不需要判断 Axios 或原生 Promise 的差异。
 */
export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status?: number

  constructor(
    code: ApiErrorCode,
    message: string,
    options: { status?: number; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'ApiError'
    this.code = code
    this.status = options.status
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

/**
 * 后端未给出可识别的 `error.code` 时，按 HTTP 状态码兜底。
 *
 * 注意：后端的业务 404 一定带 `error.code`（`NO_ZHIHU_RESULTS` /
 * `ANALYSIS_JOB_NOT_FOUND`），因此没有 code 的 404 只可能是路由不存在或反代没转发，
 * 这里映射成 `ENDPOINT_NOT_FOUND` 而不是「没搜到内容」。
 */
const STATUS_TO_CODE: Record<number, ApiErrorCode> = {
  400: 'INVALID_REQUEST',
  401: 'ZHIHU_NOT_LOGGED_IN',
  404: 'ENDPOINT_NOT_FOUND',
  429: 'ZHIHU_RATE_LIMITED',
  500: 'INTERNAL_ERROR',
  503: 'ZHIHU_NOT_CONFIGURED',
  504: 'ANALYSIS_JOB_TIMEOUT',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * 读取后端约定的错误体 `{ error: { code, message, details } }`。
 *
 * 上游返回 HTML、纯文本或空响应时不能假定结构，因此逐层做类型判断。
 */
function readErrorPayload(data: unknown): { code?: string; message?: string } {
  if (!isRecord(data)) return {}

  const payload = data as ApiErrorPayload
  const error = isRecord(payload.error) ? payload.error : undefined
  if (!error) return {}

  return {
    code: typeof error.code === 'string' ? error.code : undefined,
    message: typeof error.message === 'string' ? error.message : undefined,
  }
}

function statusToCode(status: number | undefined): ApiErrorCode {
  if (status === undefined) return 'UNKNOWN_ERROR'

  const known = STATUS_TO_CODE[status]
  if (known) return known

  return status >= 500 ? 'INTERNAL_ERROR' : 'INVALID_REQUEST'
}

/**
 * 把任意异常归一化成 `ApiError`。
 *
 * 判定顺序按「信息量从高到低」：已是 ApiError → Axios 取消/超时 → 无响应
 * （网络层失败）→ 后端错误体里的 code → HTTP 状态码 → 兜底未知错误。
 */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error

  if (axios.isAxiosError(error)) {
    if (error.code === 'ERR_CANCELED') {
      return new ApiError('REQUEST_CANCELLED', '请求已取消。', { cause: error })
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError('REQUEST_TIMEOUT', '请求超时。', { cause: error })
    }

    if (!error.response) {
      return new ApiError('NETWORK_ERROR', '无法连接服务。', { cause: error })
    }

    const { status } = error.response
    const payload = readErrorPayload(error.response.data)
    const code = isApiErrorCode(payload.code) ? payload.code : statusToCode(status)

    return new ApiError(code, payload.message ?? '服务返回了错误响应。', {
      status,
      cause: error,
    })
  }

  return new ApiError('UNKNOWN_ERROR', '出现未知错误。', { cause: error })
}
