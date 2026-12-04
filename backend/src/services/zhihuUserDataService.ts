import axios from 'axios'

import { env } from '../config/env.js'
import type { ZhihuSession } from './zhihuOAuthService.js'
import { AppError } from '../utils/errors.js'

interface ZhihuDataResponse<T> {
  Code?: number
  Message?: string
  Data?: T
}

export interface ZhihuUserContentItem {
  ContentType?: string
  Url?: string
  Title?: string
  Summary?: string
  LikeCount?: number
  FavoriteCount?: number
}

export interface ZhihuUserItemsData<T> {
  Items?: T[]
  Paging?: {
    IsEnd?: boolean
    NextOffset?: string
    Totals?: number
  }
}

export async function getFollowees(session: ZhihuSession, offset: string, limit: number) {
  return getUserData('/api/v1/user/followees', session, { Offset: offset, Limit: limit })
}

export async function getContents(session: ZhihuSession, offset: string, limit: number, contentType: string) {
  return getUserData('/api/v1/user/contents', session, {
    Offset: offset,
    Limit: limit,
    ContentType: contentType,
    SortField: 'ts',
    SortOrder: 'desc',
  })
}

export async function getRecentFavorites(session: ZhihuSession, limit: number) {
  return getUserData<ZhihuUserItemsData<ZhihuUserContentItem>>('/api/v1/user/collections', session, { Limit: limit })
}

export async function getFavoriteLists(session: ZhihuSession, limit: number) {
  return getUserData('/api/v1/user/favlists', session, { Limit: limit })
}

export async function getFavoriteItems(session: ZhihuSession, favlistUrlToken: string, offset: string, limit: number) {
  return getUserData('/api/v1/user/favlist_contents', session, {
    FavlistUrlToken: favlistUrlToken,
    Offset: offset,
    Limit: limit,
  })
}

async function getUserData<T>(path: string, session: ZhihuSession, params: Record<string, string | number>) {
  if (!env.ZHIHU_ACCESS_SECRET) {
    throw new AppError(503, 'ZHIHU_NOT_CONFIGURED', '后端尚未配置知乎 Access Secret，暂时无法读取用户数据。')
  }

  try {
    const response = await axios.get<ZhihuDataResponse<T>>(path, {
      baseURL: env.ZHIHU_API_BASE,
      timeout: env.REQUEST_TIMEOUT_MS,
      params,
      headers: {
        Authorization: `Bearer ${env.ZHIHU_ACCESS_SECRET}`,
        'X-OAuth-Token': session.accessToken,
        'X-Request-Timestamp': Math.floor(Date.now() / 1000).toString(),
        'Content-Type': 'application/json',
      },
    })
    if (response.data.Code && response.data.Code !== 0) {
      throw new AppError(502, 'ZHIHU_USER_DATA_ERROR', response.data.Message || '知乎用户数据接口返回错误。')
    }
    return (response.data.Data ?? {}) as T
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      if (status === 401) {
        throw new AppError(401, 'ZHIHU_OAUTH_TOKEN_INVALID', '知乎用户授权已失效，请重新登录。')
      }
      if (status === 429) {
        throw new AppError(429, 'ZHIHU_RATE_LIMITED', '知乎接口触发频率限制，请稍后重试。')
      }
      throw new AppError(502, 'ZHIHU_USER_DATA_ERROR', '知乎用户数据暂时不可用。', { status })
    }
    throw error
  }
}
