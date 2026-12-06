import { randomUUID } from 'node:crypto'

import axios from 'axios'

import { env } from '../config/env.js'
import { sharedStore } from './memoryStore.js'
import { OAuthSessionStore } from './oauthSessionStore.js'
import { AppError } from '../utils/errors.js'

export interface ZhihuOAuthUser {
  uid?: string
  hash_id?: string
  fullname?: string
  gender?: string
  headline?: string
  description?: string
  avatar_path?: string
  url?: string
}

export interface ZhihuSession {
  accessToken: string
  expiresAt: number
  user: ZhihuOAuthUser
}

interface OAuthState {
  createdAt: string
}

const STATE_KEY_PREFIX = 'oauth-state:'
const persistentSessions = new OAuthSessionStore<ZhihuSession>(
  env.ZHIHU_OAUTH_SESSION_STORE_PATH,
  env.ZHIHU_OAUTH_APP_KEY ?? 'oauth-not-configured',
)

export function buildZhihuAuthorizationUrl() {
  requireOAuthConfig()
  const state = randomUUID()
  const url = new URL('/authorize', env.ZHIHU_OAUTH_BASE)
  url.searchParams.set('redirect_uri', env.ZHIHU_OAUTH_REDIRECT_URI as string)
  url.searchParams.set('app_id', env.ZHIHU_OAUTH_APP_ID as string)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('state', state)
  return { url: url.toString(), state }
}

export async function saveOAuthState(state: string) {
  await sharedStore.set<OAuthState>(stateKey(state), { createdAt: new Date().toISOString() }, env.ZHIHU_OAUTH_STATE_TTL_MS)
}

export async function exchangeOAuthCode(code: string, callbackState?: string) {
  requireOAuthConfig()
  if (callbackState) {
    const storedState = await sharedStore.get<OAuthState>(stateKey(callbackState))
    if (!storedState) {
      throw new AppError(400, 'ZHIHU_OAUTH_STATE_INVALID', '知乎登录请求已过期，请重新登录。')
    }
    await sharedStore.delete(stateKey(callbackState))
  }

  try {
    const form = new URLSearchParams({
      app_id: env.ZHIHU_OAUTH_APP_ID as string,
      app_key: env.ZHIHU_OAUTH_APP_KEY as string,
      grant_type: 'authorization_code',
      redirect_uri: env.ZHIHU_OAUTH_REDIRECT_URI as string,
      code,
    })
    const tokenResponse = await axios.post<{ access_token?: string; expires_in?: number }>(
      '/access_token',
      form.toString(),
      {
        baseURL: env.ZHIHU_OAUTH_BASE,
        timeout: env.REQUEST_TIMEOUT_MS,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      },
    )
    const accessToken = tokenResponse.data.access_token
    if (!accessToken) {
      throw new AppError(502, 'ZHIHU_OAUTH_TOKEN_INVALID', '知乎 OAuth 没有返回有效 Token。')
    }

    const userResponse = await axios.get<ZhihuOAuthUser>('/user', {
      baseURL: env.ZHIHU_OAUTH_BASE,
      timeout: env.REQUEST_TIMEOUT_MS,
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const user = normalizeUser(userResponse.data)
    if (!user.uid && !user.hash_id) {
      throw new AppError(502, 'ZHIHU_OAUTH_USER_INVALID', '知乎没有返回有效的用户信息。')
    }

    const expiresInMs = Math.max(60_000, (tokenResponse.data.expires_in ?? 3_600) * 1000)
    const sessionLifetimeMs = Math.min(env.ZHIHU_OAUTH_SESSION_TTL_MS, expiresInMs)
    const sessionId = randomUUID()
    const session: ZhihuSession = {
      accessToken,
      expiresAt: Date.now() + sessionLifetimeMs,
      user,
    }
    await persistentSessions.set(sessionId, session)
    return { sessionId, user, expiresAt: session.expiresAt }
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    if (axios.isAxiosError(error)) {
      throw new AppError(502, 'ZHIHU_OAUTH_UPSTREAM_ERROR', '知乎 OAuth 授权暂时不可用。', {
        status: error.response?.status,
      })
    }
    throw error
  }
}

export async function getSession(sessionId: string | undefined) {
  if (!sessionId) {
    throw new AppError(401, 'ZHIHU_NOT_LOGGED_IN', '请先登录知乎。')
  }
  const session = await persistentSessions.get(sessionId)
  if (!session || session.expiresAt <= Date.now()) {
    await persistentSessions.delete(sessionId)
    throw new AppError(401, 'ZHIHU_SESSION_EXPIRED', '知乎登录已过期，请重新登录。')
  }
  return session
}

export async function deleteSession(sessionId: string | undefined) {
  if (sessionId) {
    await persistentSessions.delete(sessionId)
  }
}

function requireOAuthConfig() {
  if (!env.ZHIHU_OAUTH_APP_ID || !env.ZHIHU_OAUTH_APP_KEY || !env.ZHIHU_OAUTH_REDIRECT_URI) {
    throw new AppError(503, 'ZHIHU_OAUTH_NOT_CONFIGURED', '后端尚未配置知乎 OAuth App ID、App Key 或回调地址。')
  }
}

function stateKey(state: string) {
  return `${STATE_KEY_PREFIX}${state}`
}

function normalizeUser(user: ZhihuOAuthUser) {
  return {
    ...user,
    uid: user.uid === undefined ? undefined : String(user.uid),
  }
}
