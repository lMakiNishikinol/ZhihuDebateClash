import { API_BASE_PATH } from '@/constants/api'

/**
 * 环境与运行配置的唯一解析入口。
 *
 * 业务代码只从 `env` 读取配置，不直接访问 `import.meta.env`，
 * 便于在测试里替换、也便于集中记录每个变量的含义与默认值。
 */

export const env = {
  /** API 基地址，默认 `/api`。Vite 会把它写入构建产物，变更后需重新构建。 */
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL?.trim() || API_BASE_PATH,
  /** 开发环境标记。 */
  isDev: import.meta.env.DEV,
} as const

export type AppEnv = typeof env

/**
 * 拼出可交给浏览器的完整地址。
 *
 * `apiBaseUrl` 可能是相对前缀（同源反代），也可能是绝对地址（分域部署）。
 * OAuth 登录入口必须用 `window.location` 跳转，因此需要一个可直接访问的地址。
 */
export function apiUrl(path: string): string {
  const base = env.apiBaseUrl.replace(/\/+$/, '')
  const suffix = path.startsWith('/') ? path : `/${path}`
  return `${base}${suffix}`
}
