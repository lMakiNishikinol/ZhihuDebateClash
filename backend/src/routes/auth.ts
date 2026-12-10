import { Router, type Response } from 'express'

import { env } from '../config/env.js'
import { clearSessionCookie, readCookie, setSessionCookie } from '../utils/cookies.js'
import { AppError } from '../utils/errors.js'
import { getContents, getFavoriteItems, getFavoriteLists, getFollowees, getRecentFavorites } from '../services/zhihuUserDataService.js'
import {
  buildZhihuAuthorizationUrl,
  deleteSession,
  exchangeOAuthCode,
  getSession,
  saveOAuthState,
} from '../services/zhihuOAuthService.js'

export const authRouter = Router()

authRouter.use((_request, response, next) => {
  response.setHeader('Cache-Control', 'private, no-store')
  next()
})

authRouter.get('/auth/zhihu/start', async (request, response, next) => {
  try {
    const { url, state } = buildZhihuAuthorizationUrl()
    await saveOAuthState(state)
    response.redirect(url)
  } catch (error) {
    if (request.accepts(['json', 'html']) === 'html') {
      redirectToApp(response, 'error')
      return
    }
    next(error)
  }
})

authRouter.get('/auth/zhihu/callback', async (request, response, next) => {
  try {
    const code = queryString(request.query.authorization_code) ?? queryString(request.query.code)
    if (!code) {
      throw new AppError(400, 'ZHIHU_OAUTH_CODE_MISSING', '知乎登录回调缺少授权码。')
    }
    const callbackState = queryString(request.query.state)
    const result = await exchangeOAuthCode(code, callbackState)
    setSessionCookie(
      response,
      env.ZHIHU_OAUTH_COOKIE_NAME,
      result.sessionId,
      Math.max(60_000, result.expiresAt - Date.now()),
      env.ZHIHU_OAUTH_COOKIE_SECURE,
    )

    redirectToApp(response, 'success')
  } catch (error) {
    if (request.accepts(['json', 'html']) === 'html') {
      redirectToApp(response, 'error')
      return
    }
    next(error)
  }
})

authRouter.post('/auth/zhihu/logout', async (request, response, next) => {
  try {
    await deleteSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    clearSessionCookie(response, env.ZHIHU_OAUTH_COOKIE_NAME, env.ZHIHU_OAUTH_COOKIE_SECURE)
    response.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/me', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    response.json({ user: session.user, expiresAt: session.expiresAt })
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/followees', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    response.json(await getFollowees(session, queryOffset(request.query.offset), queryLimit(request.query.limit)))
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/contents', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    const contentType = queryString(request.query.contentType) ?? 'all'
    response.json(await getContents(session, queryOffset(request.query.offset), queryLimit(request.query.limit), contentType))
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/favorites/recent', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    response.json(await getRecentFavorites(session, queryLimit(request.query.limit)))
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/favorites/lists', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    response.json(await getFavoriteLists(session, queryLimit(request.query.limit)))
  } catch (error) {
    next(error)
  }
})

authRouter.get('/auth/zhihu/favorites/items', async (request, response, next) => {
  try {
    const session = await getSession(readCookie(request, env.ZHIHU_OAUTH_COOKIE_NAME))
    const favlistUrlToken = queryString(request.query.favlistUrlToken)
    if (!favlistUrlToken) {
      throw new AppError(400, 'INVALID_REQUEST', 'favlistUrlToken 不能为空。')
    }
    response.json(await getFavoriteItems(
      session,
      favlistUrlToken,
      queryOffset(request.query.offset),
      queryLimit(request.query.limit),
    ))
  } catch (error) {
    next(error)
  }
})

function redirectToApp(response: Response, result: 'success' | 'error') {
  const target = new URL(env.ZHIHU_OAUTH_SUCCESS_REDIRECT_URI ?? env.CORS_ORIGIN)
  target.searchParams.set('oauth', result)
  response.redirect(target.toString())
}

function queryString(value: unknown) {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : undefined
  }
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function queryOffset(value: unknown) {
  const offset = queryString(value) ?? '0'
  if (!/^\d+$/.test(offset)) {
    throw new AppError(400, 'INVALID_REQUEST', 'offset 必须是非负整数。')
  }
  return offset
}

function queryLimit(value: unknown) {
  const raw = Number(queryString(value) ?? 20)
  if (!Number.isInteger(raw) || raw < 1 || raw > 50) {
    throw new AppError(400, 'INVALID_REQUEST', 'limit 必须是 1 到 50 之间的整数。')
  }
  return raw
}
