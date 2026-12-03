import { isApiErrorCode } from '@/constants/api'
import type { ApiErrorCode, ApiErrorDescriptor } from '@/types/api'

/**
 * 错误码到面向用户文案的映射。
 *
 * 约定：不把内部异常、上游原始报错或凭证信息展示给用户；
 * 断言不出原因的错误一律走兜底文案，不猜测具体成因。
 */
const DESCRIPTORS: Record<ApiErrorCode, ApiErrorDescriptor> = {
  INVALID_INPUT: {
    title: '输入有误',
    description: '请检查提交的议题或链接格式后重试。',
    retryable: false,
  },
  PRESET_NOT_FOUND: {
    title: '预制议题不存在',
    description: '该演示议题可能已被移除，请返回议题入口重新选择。',
    retryable: false,
  },
  RATE_LIMITED: {
    title: '请求过于频繁',
    description: '上游接口暂时限制了访问频率，请稍后再试。',
    retryable: true,
  },
  UPSTREAM_UNAVAILABLE: {
    title: '内容暂时不可用',
    description: '内容服务没有正常返回，请稍后重试。',
    retryable: true,
  },
  UPSTREAM_TIMEOUT: {
    title: '内容响应超时',
    description: '内容服务响应过慢，请稍后重试或换一个议题。',
    retryable: true,
  },
  INTERNAL_ERROR: {
    title: '服务暂时异常',
    description: '服务端处理失败，请稍后重试。',
    retryable: true,
  },
  INVALID_RESPONSE: {
    title: '返回内容无法解析',
    description:
      '服务返回的不是约定的 JSON。后端可能未启动，或接口路径与 VITE_API_BASE_URL 不一致；请确认后端就绪后再重试。',
    retryable: false,
  },
  ENDPOINT_NOT_FOUND: {
    title: '接口不存在',
    description:
      '请求的接口返回 404。后端可能还没有实现该路由，或反向代理没有转发 API 请求；请确认后端已部署该接口。',
    retryable: false,
  },
  NETWORK_ERROR: {
    title: '无法连接服务',
    description: '请检查网络，或确认后端服务已经启动。',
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
