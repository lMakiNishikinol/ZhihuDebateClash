interface ImportMetaEnv {
  /** API 基地址前缀；默认 `/api`，分域部署时填后端完整地址。 */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
