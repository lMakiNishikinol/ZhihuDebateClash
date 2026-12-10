import { getZhihuSession, logoutZhihuUser } from '@/api/auth'
import type { AuthStatus, ZhihuUser } from '@/api/auth'
import { toApiError } from '@/api/errors'
import { asApiErrorCode } from '@/constants/api'
import { createAppStore } from '@/stores/createAppStore'
import type { ApiErrorCode } from '@/types/api'

/**
 * 登录态。
 *
 * 后端用 HttpOnly Cookie 保存 OAuth 会话，前端只能通过 `/api/auth/zhihu/me`
 * 判断是否已登录。`oauthAvailable` 来自推荐接口的 `oauthAvailable` 字段：
 * 后端没配置 OAuth 时它是 false，页面据此隐藏登录入口（交接文档 7.1、10）。
 */
interface AuthState {
  status: AuthStatus
  user: ZhihuUser | null
  expiresAt: number | null
  /** `null` 表示还没从推荐接口拿到这一信息。 */
  oauthAvailable: boolean | null
  errorCode: ApiErrorCode | null

  /** 探测当前登录态；未登录不是错误。 */
  refresh: () => Promise<void>
  setOauthAvailable: (available: boolean) => void
  logout: () => Promise<void>
}

export const useAuthStore = createAppStore<AuthState>()('auth', (set) => ({
  status: 'unknown',
  user: null,
  expiresAt: null,
  oauthAvailable: null,
  errorCode: null,

  refresh: async () => {
    try {
      const session = await getZhihuSession()

      set((draft) => {
        draft.errorCode = null
        if (session) {
          draft.status = 'authenticated'
          draft.user = session.user
          draft.expiresAt = session.expiresAt
          return
        }
        draft.status = 'anonymous'
        draft.user = null
        draft.expiresAt = null
      })
    } catch (error) {
      set((draft) => {
        // 探测失败按匿名处理，不阻塞主流程；错误码留给需要提示的位置。
        draft.status = 'anonymous'
        draft.user = null
        draft.expiresAt = null
        draft.errorCode = asApiErrorCode(toApiError(error).code)
      })
    }
  },

  setOauthAvailable: (available) => {
    set((draft) => {
      draft.oauthAvailable = available
    })
  },

  logout: async () => {
    try {
      await logoutZhihuUser()
      set((draft) => {
        draft.status = 'anonymous'
        draft.user = null
        draft.expiresAt = null
        draft.errorCode = null
      })
    } catch (error) {
      set((draft) => {
        draft.errorCode = asApiErrorCode(toApiError(error).code) ?? 'UNKNOWN_ERROR'
      })
    }
  },
}))
