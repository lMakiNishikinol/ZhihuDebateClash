import { apiClient } from '@/api/apiClient'
import { ApiError, toApiError } from '@/api/errors'
import { AUTH_ENDPOINTS } from '@/constants/api'
import { apiUrl } from '@/config/env'
import type { ZhihuSession, ZhihuUser } from './types'

/**
 * 知乎 OAuth 与用户信息。
 *
 * 约定（见交接文档第 7 节）：
 * - 登录入口必须用浏览器跳转，不能用 Axios 请求；
 * - 会话保存在 HttpOnly Cookie 里，前端只通过 `/me` 判断登录态；
 * - 未登录返回 401，属于正常状态，不当作错误抛出。
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUser(value: unknown): value is ZhihuUser {
  return isRecord(value) && typeof value.uid === 'string' && typeof value.fullname === 'string'
}

/** 登录入口地址，交给 `window.location` 跳转。 */
export function getZhihuLoginUrl(): string {
  return apiUrl(AUTH_ENDPOINTS.start)
}

/**
 * 查询当前登录态。
 *
 * - 已登录返回会话信息；
 * - 未登录（401）返回 `null`，让调用方按匿名处理；
 * - 其他错误（网络、未配置 OAuth 等）继续抛出，由调用方决定是否提示。
 */
export async function getZhihuSession(signal?: AbortSignal): Promise<ZhihuSession | null> {
  try {
    const { data } = await apiClient.get<unknown>(AUTH_ENDPOINTS.me, { signal })

    if (!isRecord(data) || !isUser(data.user)) {
      throw new ApiError('MALFORMED_RESPONSE', '用户信息返回的字段不符合接口约定。')
    }

    return {
      user: data.user,
      expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : null,
    }
  } catch (error) {
    const apiError = toApiError(error)
    if (apiError.code === 'ZHIHU_NOT_LOGGED_IN' || apiError.status === 401) {
      return null
    }
    throw apiError
  }
}

/** 退出登录：后端清 Cookie 并从内存删除会话。 */
export async function logoutZhihuUser(signal?: AbortSignal): Promise<void> {
  await apiClient.post<unknown>(AUTH_ENDPOINTS.logout, undefined, { signal })
}
