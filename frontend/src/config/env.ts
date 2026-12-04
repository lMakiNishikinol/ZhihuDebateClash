import { API_BASE_PATH } from '@/constants/api'

/**
 * 环境与运行配置的唯一解析入口。
 *
 * 业务代码只从 `env` 读取配置，不直接访问 `import.meta.env`，
 * 便于在测试里替换、也便于集中记录每个变量的含义与默认值。
 */

/**
 * 解析布尔型环境变量。
 *
 * Vite 注入的环境变量一律是字符串，未设置时为 `undefined`。
 * 这里只把明确的 `true`/`false`（含大小写与首尾空白）视为有效值，
 * 其余情况回退到默认值，避免把 `"0"`、`"no"` 之类的写法误判为开启。
 */
export function parseBooleanFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback

  const normalized = value.trim().toLowerCase()
  if (normalized === 'true') return true
  if (normalized === 'false') return false

  return fallback
}

/**
 * 默认使用真实后端。
 *
 * 开发环境由 Vite 把 `/api` 反代到 http://127.0.0.1:8787（见 `vite.config.ts`）；
 * 后端未启动时可以临时设置 `VITE_USE_MOCK_API=true` 走离线演示数据。
 */
const USE_MOCK_API_DEFAULT = false

export const env = {
  /** API 基地址，默认 `/api`。Vite 会把它写入构建产物，变更后需重新构建。 */
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL?.trim() || API_BASE_PATH,
  /** 是否使用前端离线演示数据代替真实请求。 */
  useMockApi: parseBooleanFlag(import.meta.env.VITE_USE_MOCK_API, USE_MOCK_API_DEFAULT),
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
