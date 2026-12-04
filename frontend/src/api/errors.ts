import axios from 'axios'

export const errorMessages: Record<string, string> = {
  INVALID_REQUEST: '请输入 1～300 个字符的议题，再试一次。',
  NO_ZHIHU_RESULTS: '没有找到相关知乎内容，试试更具体的关键词或换个问法。',
  ANALYSIS_JOB_NOT_FOUND: '这次分析已过期或不存在，请重新提交议题。',
  ANALYSIS_JOB_TIMEOUT: '分析时间超过限制，请稍后重新提交。',
  ANALYSIS_JOB_INTERRUPTED: '服务重启导致分析中断，请重新提交议题。',
  ZHIHU_RATE_LIMITED: '知乎请求较频繁，请稍等片刻再试。',
  ANALYSIS_JOB_QUEUE_FULL: '当前圆桌任务较多，请稍后再试。',
  INTERNAL_ERROR: '这次分析未能完成，请稍后重试。',
  ZHIHU_NOT_CONFIGURED: '内容服务尚未配置完成，请联系项目团队或稍后重试。',
  ZHIHU_AUTH_FAILED: '内容服务暂时无法连接，请联系项目团队或稍后重试。',
  NETWORK_ERROR: '网络连接暂时不可用，请检查连接后重试。',
}
export interface UserError {
  code: string
  message: string
}
export function userError(code: string): UserError {
  return { code, message: errorMessages[code] ?? errorMessages.INTERNAL_ERROR }
}
export function requestError(error: unknown): UserError {
  if (axios.isAxiosError(error)) {
    const code: unknown = error.response?.data?.error?.code
    if (typeof code === 'string') return userError(code)
    if (!error.response) return userError('NETWORK_ERROR')
  }
  return userError('INTERNAL_ERROR')
}
// Only transient transport/server errors are retried. Domain errors must stop polling.
export function isTransient(error: unknown) {
  if (!axios.isAxiosError(error)) return false
  if (!error.response) return true
  if (error.response.data?.error?.code) return false
  return error.response.status >= 500 || error.response.status === 429
}
