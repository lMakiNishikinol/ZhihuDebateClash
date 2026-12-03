/**
 * 接口相关固定值。
 *
 * 路径与契约按《前后端开发任务与协作清单》第 5 节草案整理，
 * 该草案尚未与后端冻结，字段或路径变更时同步修改本文件与 `@/api/topic`。
 */
import type { ApiErrorCode } from '@/types/api'

/** 前端默认 API 前缀，可通过 `VITE_API_BASE_URL` 覆盖。 */
export const API_BASE_PATH = '/api'

/** Axios 默认超时时间（毫秒）。契约注明这是前端配置，不是服务端承诺。 */
export const API_TIMEOUT_MS = 10_000

/** 契约草案中的路径，均相对于 `API_BASE_PATH`。 */
export const API_ENDPOINTS = {
  health: '/health',
  topicPresets: '/topics/presets',
  topicSearch: '/topics/search',
  discussions: '/discussions',
} as const

/**
 * 全部错误码。
 *
 * 前六项是后端契约草案的取值；后四项是前端在拿不到后端 JSON 时的兜底归类。
 */
export const API_ERROR_CODES: readonly ApiErrorCode[] = [
  'INVALID_INPUT',
  'PRESET_NOT_FOUND',
  'RATE_LIMITED',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'INTERNAL_ERROR',
  'INVALID_RESPONSE',
  'ENDPOINT_NOT_FOUND',
  'NETWORK_ERROR',
  'REQUEST_TIMEOUT',
  'REQUEST_CANCELLED',
  'UNKNOWN_ERROR',
]

/** 校验后端返回的错误码是否属于已知取值，避免未知字符串直接进入 UI 文案映射。 */
export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && API_ERROR_CODES.includes(value as ApiErrorCode)
}
