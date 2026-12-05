import { isApiErrorCode } from '@/constants/api'
import type { ApiErrorCode, ApiErrorDescriptor } from '@/types/api'

/**
 * 错误码到面向用户文案的映射。
 *
 * 依据交接文档第 9 节：「前端展示 error.message，根据 code 决定是否显示
 * 重新提交、重新登录或稍后重试；不要直接展示 details」。
 * 这里统一给出标题、说明和是否提供重试入口，页面不自行拼接。
 */
const DESCRIPTORS: Record<ApiErrorCode, ApiErrorDescriptor> = {
  INVALID_REQUEST: {
    title: '输入有误',
    description: '请检查提问内容或参数后重新提交。',
    retryable: false,
  },
  NO_ZHIHU_RESULTS: {
    title: '没有找到相关内容',
    description: '换一种问法，或换一个更具体的角度再试。',
    retryable: false,
  },
  ZHIHU_RATE_LIMITED: {
    title: '请求过于频繁',
    description: '知乎接口暂时限制了访问频率，请稍后再试。',
    retryable: true,
  },
  ZHIHU_NOT_CONFIGURED: {
    title: '后端尚未配置知乎凭证',
    description: '后端缺少 Access Secret，暂时无法请求知乎内容。',
    retryable: false,
  },
  ZHIHU_NOT_LOGGED_IN: {
    title: '需要登录知乎',
    description: '该功能依赖知乎账号授权，请先完成登录。',
    retryable: false,
  },
  ZHIHU_SESSION_EXPIRED: {
    title: '登录已过期',
    description: '登录状态失效了，请重新登录。',
    retryable: false,
  },
  ZHIHU_AUTH_FAILED: {
    title: '知乎授权异常',
    description: '后端调用知乎授权失败，请联系维护者检查凭证配置。',
    retryable: false,
  },
  ZHIHU_OAUTH_NOT_CONFIGURED: {
    title: '暂不支持知乎登录',
    description: '后端还没有配置 OAuth 应用信息，登录入口暂不可用。',
    retryable: false,
  },
  ZHIHU_OAUTH_CODE_MISSING: {
    title: '登录回调不完整',
    description: '回调里缺少授权码，请重新发起登录。',
    retryable: false,
  },
  ANALYSIS_JOB_NOT_FOUND: {
    title: '分析任务不存在',
    description: '任务可能已过期或被清理，请重新提交提问。',
    retryable: false,
  },
  ANALYSIS_JOB_QUEUE_FULL: {
    title: '任务队列已满',
    description: '当前分析任务较多，请稍后再提交。',
    retryable: true,
  },
  ANALYSIS_JOB_TIMEOUT: {
    title: '分析超时',
    description: '任务执行超过了后端限制，请重新提交或缩小检索预算。',
    retryable: false,
  },
  ANALYSIS_JOB_INTERRUPTED: {
    title: '任务被中断',
    description: '后端服务重启导致原任务中断，请重新提交。',
    retryable: false,
  },
  INTERNAL_ERROR: {
    title: '服务暂时异常',
    description: '后端处理失败，请稍后重试。',
    retryable: true,
  },
  MALFORMED_RESPONSE: {
    title: '返回内容无法解析',
    description:
      '服务返回的不是约定的 JSON。后端可能未启动，或接口路径与 VITE_API_BASE_URL 不一致；请确认后端就绪后再试。',
    retryable: false,
  },
  ENDPOINT_NOT_FOUND: {
    title: '接口不存在',
    description:
      '请求的接口返回 404。后端可能还没有该路由，或开发代理没有转发 /api；请确认后端已启动。',
    retryable: false,
  },
  NETWORK_ERROR: {
    title: '无法连接服务',
    description: '请检查网络，或确认后端服务（默认 8787 端口）已经启动。',
    retryable: true,
  },
  REQUEST_TIMEOUT: {
    title: '请求超时',
    description: '等待响应超过了前端设定的时间，请重试。',
    retryable: true,
  },
  REQUEST_CANCELLED: {
    title: '请求已取消',
    description: '本次请求被取消，可以重新发起。',
    retryable: true,
  },
  UNKNOWN_ERROR: {
    title: '出现未知错误',
    description: '请刷新页面重试；问题持续时请把操作步骤反馈给开发。',
    retryable: true,
  },
}

const UNKNOWN_DESCRIPTOR = DESCRIPTORS.UNKNOWN_ERROR

/**
 * 取得错误码对应的用户文案。
 *
 * 传入空值或未知字符串时返回兜底文案，不抛出异常，
 * 保证任何异常路径下页面都有可读提示而不是空白。
 */
export function describeApiError(code: string | null | undefined): ApiErrorDescriptor {
  if (!isApiErrorCode(code)) return UNKNOWN_DESCRIPTOR
  return DESCRIPTORS[code]
}
