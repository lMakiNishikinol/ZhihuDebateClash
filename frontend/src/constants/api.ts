/**
 * 接口相关固定值。
 *
 * 路径取自 `docs/前后端交接技术文档.md` 与 `backend/src/routes/`，
 * 后端实现变更时同步修改本文件与 `@/api/roundtable`。
 */
import type { ApiErrorCode } from '@/types/api'

/** 前端默认 API 前缀；开发环境由 Vite 反代到后端（默认 http://127.0.0.1:8787）。 */
export const API_BASE_PATH = '/api'

/** Axios 默认超时。同步分析可能较慢，页面默认走异步任务，不依赖这个超时。 */
export const API_TIMEOUT_MS = 30_000

/** 后端路径，均相对于 `API_BASE_PATH`。 */
export const API_ENDPOINTS = {
  health: '/health',
  recommendations: '/recommendations/questions',
  analyze: '/roundtables/analyze',
  analysisJobs: '/roundtables/analyze/jobs',
  kanshanChat: '/roundtables/chat',
} as const

/** OAuth 相关路径。登录入口必须用浏览器跳转，不要用 Axios 请求。 */
export const AUTH_ENDPOINTS = {
  start: '/auth/zhihu/start',
  me: '/auth/zhihu/me',
  logout: '/auth/zhihu/logout',
} as const

/** 默认检索预算。后端默认 30，文档建议 Demo 使用 30–100。 */
export const ANALYSIS_DEFAULT_BUDGET = 30

/** 推荐问题的 limit 约束（后端为 1–12，默认 4）。 */
export const RECOMMENDATION_LIMIT = { min: 1, max: 12, defaultValue: 4 } as const

/**
 * 全部错误码。
 *
 * 前 14 项来自后端 `error.code`（见交接文档第 9 节），后面几项是前端在拿不到
 * 后端 JSON 时的兜底归类，不属于后端契约。
 */
export const API_ERROR_CODES: readonly ApiErrorCode[] = [
  'INVALID_REQUEST',
  'NO_ZHIHU_RESULTS',
  'ZHIHU_RATE_LIMITED',
  'ZHIHU_NOT_CONFIGURED',
  'ZHIHU_NOT_LOGGED_IN',
  'ZHIHU_SESSION_EXPIRED',
  'ZHIHU_AUTH_FAILED',
  'ZHIHU_OAUTH_NOT_CONFIGURED',
  'ZHIHU_OAUTH_CODE_MISSING',
  'ANALYSIS_JOB_NOT_FOUND',
  'ANALYSIS_JOB_QUEUE_FULL',
  'ANALYSIS_JOB_TIMEOUT',
  'ANALYSIS_JOB_INTERRUPTED',
  'INTERNAL_ERROR',
  'MALFORMED_RESPONSE',
  'ENDPOINT_NOT_FOUND',
  'NETWORK_ERROR',
  'REQUEST_TIMEOUT',
  'REQUEST_CANCELLED',
  'UNKNOWN_ERROR',
]

/** 校验后端返回的错误码是否已知，未知码统一走兜底文案。 */
export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && API_ERROR_CODES.includes(value as ApiErrorCode)
}

/**
 * 把任意字符串收敛成已知错误码。
 *
 * `ApiError.code` 保持 `string`，因为后端将来可能新增码；
 * 需要 `ApiErrorCode` 的位置（Store、RequestState）用这个函数过一道，
 * 未知码退回 `null`，由调用方走兜底文案。
 */
export function asApiErrorCode(value: string | null | undefined): ApiErrorCode | null {
  return isApiErrorCode(value) ? value : null
}
