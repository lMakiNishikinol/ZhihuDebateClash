import axios from 'axios'
import { toApiError } from '@/api/errors'
import { env } from '@/config/env'
import { API_TIMEOUT_MS } from '@/constants/api'

/**
 * 唯一的 Axios 实例。
 *
 * 业务代码禁止使用 `fetch`，也不应自行新建 Axios 实例（见 `eslint.config.js`）。
 * 各业务域在 `@/api/<domain>` 内部调用它，页面与 Store 只依赖域模块。
 *
 * `withCredentials` 必须为 true：知乎 OAuth 会话保存在 HttpOnly Cookie 中，
 * 前后端分域部署时浏览器只有在允许携带 Cookie 时才会带上它（交接文档 4.2）。
 */
export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: API_TIMEOUT_MS,
  withCredentials: true,
})

/**
 * 把底层异常统一转成 `ApiError`。
 *
 * 这样域模块与页面只需要处理 `ApiError.code`，
 * 不必分别判断 Axios 错误、超时、取消或非 JSON 响应。
 */
apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(toApiError(error)),
)
