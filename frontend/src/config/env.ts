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
 * 默认开启演示模式。
 *
 * 仓库目前没有后端，`deploy/nginx.conf` 还会把 `/api` 直接返回 404，
 * 因此未配置时必须以演示数据运行，页面才不会一进来就是错误态。
 * 接真实后端时在 `.env.local` 设置 `VITE_USE_MOCK_API=false`。
 */
const USE_MOCK_API_DEFAULT = true

export const env = {
  /** API 基地址，默认 `/api`。Vite 会把它写入构建产物，变更后需重新构建。 */
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL?.trim() || API_BASE_PATH,
  /** 是否使用本地演示数据代替真实请求。 */
  useMockApi: parseBooleanFlag(import.meta.env.VITE_USE_MOCK_API, USE_MOCK_API_DEFAULT),
  /** 开发环境标记。 */
  isDev: import.meta.env.DEV,
} as const

export type AppEnv = typeof env
