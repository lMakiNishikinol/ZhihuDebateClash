/**
 * 跨业务域共享的接口类型。
 *
 * 错误码以 `backend/src/utils/errors.ts` 与交接文档第 9 节为准；
 * 前端自造的兜底码在注释里单独标出，不属于后端契约。
 */
export type ApiErrorCode =
  // —— 后端返回 ——
  | 'INVALID_REQUEST'
  | 'NO_ZHIHU_RESULTS'
  | 'ZHIHU_RATE_LIMITED'
  | 'ZHIHU_NOT_CONFIGURED'
  | 'ZHIHU_NOT_LOGGED_IN'
  | 'ZHIHU_SESSION_EXPIRED'
  | 'ZHIHU_AUTH_FAILED'
  | 'ZHIHU_OAUTH_NOT_CONFIGURED'
  | 'ZHIHU_OAUTH_CODE_MISSING'
  | 'ANALYSIS_JOB_NOT_FOUND'
  | 'ANALYSIS_JOB_QUEUE_FULL'
  | 'ANALYSIS_JOB_TIMEOUT'
  | 'ANALYSIS_JOB_INTERRUPTED'
  | 'INTERNAL_ERROR'
  // —— 前端兜底（不属于后端契约），见 api/errors.ts 的 LOCAL_ERROR_CODES ——
  | 'MALFORMED_RESPONSE'
  | 'ENDPOINT_NOT_FOUND'
  | 'NETWORK_ERROR'
  | 'REQUEST_TIMEOUT'
  | 'REQUEST_CANCELLED'
  | 'UNKNOWN_ERROR'

/** 内容来源：后端分析结果的 `mode`、推荐结果的 `mode` 会映射到这里。 */
export type DataOrigin = 'preset' | 'live' | 'cache'

/** 观点产生方式。后端只做 AI 归纳，因此视图层恒为 `ai`。 */
export type PerspectiveOrigin = 'human' | 'ai' | 'summary'

/** 观点关系的可信状态。后端尚未提供关系，`inferred` 只能用于标注推断。 */
export type VerificationStatus = 'verified' | 'inferred'

/** 观点之间的关系类型。 */
export type EdgeRelation = 'support' | 'challenge' | 'refine'

/** 后端约定的错误体：`{ "error": { "code": "...", "message": "...", "details"?: ... } }`。 */
export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

/** 面向用户的错误描述，由 `@/utils/apiErrorMessages` 生成。 */
export interface ApiErrorDescriptor {
  title: string
  description: string
  /** 是否值得让用户点「重试」；输入错误、未登录、任务不存在等确定性错误不重试。 */
  retryable: boolean
}
