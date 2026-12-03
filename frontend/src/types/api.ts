/**
 * 跨业务域共享的接口类型。
 *
 * 错误码取值来自《前后端开发任务与协作清单》第 5 节的契约草案（尚未与后端冻结）：
 * `INVALID_INPUT`、`PRESET_NOT_FOUND`、`RATE_LIMITED`、`UPSTREAM_UNAVAILABLE`、
 * `UPSTREAM_TIMEOUT`、`INTERNAL_ERROR`。
 *
 * 以下取值是前端自行归类、**不属于**后端契约：
 * - `NETWORK_ERROR`、`REQUEST_TIMEOUT`、`REQUEST_CANCELLED`、`UNKNOWN_ERROR`：
 *   拿不到后端 JSON 时的兜底；
 * - `INVALID_RESPONSE`：响应不是 JSON 或字段不符合约定（例如反向代理把
 *   `/api` 回退成了首页 HTML）。这类错误重试不会自愈，因此不提供重试入口；
 * - `ENDPOINT_NOT_FOUND`：列表、健康检查这类**整体接口**返回 404，语义是
 *   「接口不存在或未部署」，与「某个预制议题不存在」（`PRESET_NOT_FOUND`）不同。
 */
export type ApiErrorCode =
  | 'INVALID_INPUT'
  | 'PRESET_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UPSTREAM_TIMEOUT'
  | 'INTERNAL_ERROR'
  | 'INVALID_RESPONSE'
  | 'ENDPOINT_NOT_FOUND'
  | 'NETWORK_ERROR'
  | 'REQUEST_TIMEOUT'
  | 'REQUEST_CANCELLED'
  | 'UNKNOWN_ERROR'

/**
 * 内容来源：预制、实时或缓存。
 *
 * 该枚举被多个业务域与展示层共用，因此放在共享类型里；
 * `@/api/topic/types` 会重新导出以保持业务域入口一致。
 */
export type DataOrigin = 'preset' | 'live' | 'cache'

/** 后端约定的错误响应体：`{ "error": { "code": "...", "message": "..." } }`。 */
export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
  }
}

/** 面向用户的错误描述，由 `@/utils/apiErrorMessages` 生成。 */
export interface ApiErrorDescriptor {
  title: string
  description: string
  /** 是否值得让用户点「重试」；输入有误、预制内容不存在等确定性错误不重试。 */
  retryable: boolean
}
