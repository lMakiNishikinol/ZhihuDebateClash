/**
 * 知乎用户与会话类型。
 *
 * 字段名与后端保持一致（`uid`、`hash_id` 等下划线命名是知乎接口原样返回的，
 * 不做重命名，避免与后端核对时来回翻译）。
 */

export interface ZhihuUser {
  uid: string
  hash_id?: string
  fullname: string
  headline?: string
  description?: string
  avatar_path?: string
  url?: string
}

export interface ZhihuSession {
  user: ZhihuUser
  /** 会话过期时间戳（毫秒）；后端未返回时为 null。 */
  expiresAt: number | null
}

/** 页面使用的登录态。`unknown` 表示还没有探测过。 */
export type AuthStatus = 'unknown' | 'anonymous' | 'authenticated'
